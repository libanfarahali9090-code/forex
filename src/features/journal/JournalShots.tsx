import { ImagePlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Card } from '../../components/ui';
import { checkImage, MAX_BEFORE, signedUrls, type Attachment, type Kind } from './data';
import { Preview } from './ScreenshotFields';

export type Shots = Record<Kind, File[]>;

const tile = 'relative aspect-[4/3] overflow-hidden rounded-xl border border-line bg-bg';
const add = `${tile} flex cursor-pointer flex-col items-center justify-center gap-1 border-dashed text-center focus-within:border-accent hover:border-accent`;

/** The journal's pictures: several before the trade, one after it. */
export function JournalShots({ existing, shots, setShots, removed, setRemoved, setError }: {
  existing: Attachment[];
  shots: Shots;
  setShots: (next: (old: Shots) => Shots) => void;
  removed: string[];
  setRemoved: (ids: string[]) => void;
  setError: (message: string) => void;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    // Without a link the picture is still listed, and can still be removed.
    signedUrls(existing.map((a) => a.storage_path)).then(setUrls).catch(() => {});
  }, [existing]);

  const saved = (kind: Kind) => existing.filter((a) => a.kind === kind && !removed.includes(a.id));
  const room = (kind: Kind) => (kind === 'before' ? Math.max(0, MAX_BEFORE - saved(kind).length - shots[kind].length) : 1);

  function choose(kind: Kind, chosen: File[]) {
    if (!chosen.length) return;
    const problem = chosen.map(checkImage).find(Boolean) ?? '';
    const good = chosen.filter((f) => !checkImage(f));
    const fits = good.slice(0, room(kind));
    setError(problem || (good.length > fits.length ? `Up to ${MAX_BEFORE} before pictures. Remove one to add another.` : ''));
    if (!fits.length) return;
    // There is only one after picture, so a new one takes the place of the saved one.
    if (kind === 'after') setRemoved(removed.filter((id) => !existing.some((a) => a.id === id && a.kind === 'after')));
    setShots((old) => ({ ...old, [kind]: kind === 'before' ? [...old.before, ...fits] : fits }));
  }

  // A pasted image fills Before until it is full, then After. A saved record that already has a
  // before picture and no after picture is waiting for its after picture.
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      const waiting = existing.some((a) => a.kind === 'before') && !saved('after').length && !shots.after.length;
      choose(room('before') && !waiting ? 'before' : 'after', [file]);
    }
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });

  const remove = (label: string, onClick: () => void) => (
    <button type="button" aria-label={label} onClick={onClick}
      className="absolute top-1 right-1 grid size-9 place-items-center rounded-full border border-line bg-card/90 text-text hover:text-danger">
      <X className="size-4" aria-hidden />
    </button>
  );

  const group = (kind: Kind) => {
    const name = kind === 'before' ? 'Before' : 'After';
    const old = saved(kind);
    const replaced = kind === 'after' && shots.after.length > 0;
    const count = (replaced ? 0 : old.length) + shots[kind].length;
    return (
      <div role="group" aria-label={`${name} pictures`} className="grid min-w-0 content-start gap-1.5"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); choose(kind, [...e.dataTransfer.files]); }}>
        <p className="text-sm font-medium">
          {name}{kind === 'before' && <span className="font-normal text-muted"> · {count} of {MAX_BEFORE}</span>}
        </p>
        <div className={kind === 'before' ? 'grid grid-cols-3 gap-2' : 'grid grid-cols-3 gap-2 sm:grid-cols-1'}>
          {!replaced && old.map((a, i) => (
            <div key={a.id} className={tile}>
              {urls[a.storage_path] && <img src={urls[a.storage_path]} alt={`Saved ${kind} screenshot ${i + 1}`} className="absolute inset-0 size-full object-contain" />}
              {remove(`Remove saved ${kind} picture ${i + 1}`, () => setRemoved([...removed, a.id]))}
            </div>
          ))}
          {shots[kind].map((file, i) => (
            <div key={`${file.name}-${file.lastModified}-${i}`} className={tile}>
              <Preview file={file} alt={`Selected ${kind} screenshot ${i + 1}`} />
              {remove(`Remove new ${kind} picture ${i + 1}`, () => setShots((s) => ({ ...s, [kind]: s[kind].filter((f) => f !== file) })))}
            </div>
          ))}
          {(kind === 'before' ? room(kind) > 0 : count === 0) && (
            <label className={add}>
              {/* Emptied on each pick, so a removed picture can be chosen again. */}
              <input type="file" accept="image/png,image/jpeg,image/webp" multiple={kind === 'before'} className="sr-only"
                aria-label={`${name} screenshot`}
                onChange={(e) => { choose(kind, [...(e.target.files ?? [])]); e.target.value = ''; }} />
              <ImagePlus className="size-6 text-accent" aria-hidden />
              <span className="px-1 text-xs text-muted">Add</span>
            </label>
          )}
        </div>
      </div>
    );
  };

  return (
    <Card title="Screenshots">
      <div className="grid gap-4 sm:grid-cols-[3fr_1fr]">
        {group('before')}
        {group('after')}
      </div>
      <p className="mt-2 text-xs text-muted">Optional. PNG, JPEG or WebP up to 5 MB. You can also drag in or paste a picture.</p>
    </Card>
  );
}
