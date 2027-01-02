import { ImagePlus } from 'lucide-react';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Button, Card } from '../../components/ui';
import { checkImage, type Kind } from './data';

export const KINDS: Kind[] = ['before', 'after'];

export function Preview({ file, alt }: { file: File; alt: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt={alt} className="absolute inset-0 size-full object-contain" /> : null;
}

export function ScreenshotFields({ has, files, setFiles, removed, setRemoved, setError }: {
  has: (kind: Kind) => boolean;
  files: Partial<Record<Kind, File>>;
  setFiles: Dispatch<SetStateAction<Partial<Record<Kind, File>>>>;
  removed: Kind[];
  setRemoved: (kinds: Kind[]) => void;
  setError: (message: string) => void;
}) {
  // Changing the key empties the file input after "Clear".
  const [cleared, setCleared] = useState(0);

  function choose(kind: Kind, file: File | undefined) {
    const problem = file ? checkImage(file) : '';
    setError(problem);
    setFiles((old) => ({ ...old, [kind]: problem ? undefined : file }));
  }

  // A pasted image fills the first empty box.
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      choose(!files.before && !has('before') ? 'before' : 'after', file);
    }
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });

  return (
    <Card title="Screenshots">
      <div className="grid grid-cols-2 gap-3">
        {KINDS.map((kind) => {
          const file = files[kind];
          return (
            <div key={kind} className="grid min-w-0 content-start gap-1.5"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); choose(kind, e.dataTransfer.files[0]); }}>
              <label className="relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border border-dashed border-line bg-bg text-center focus-within:border-accent hover:border-accent sm:aspect-video">
                <input key={cleared} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only"
                  aria-label={`${kind === 'before' ? 'Before' : 'After'} screenshot`}
                  onChange={(e) => choose(kind, e.target.files?.[0])} />
                {file ? <Preview file={file} alt={`Selected ${kind} screenshot`} /> : (
                  <>
                    <ImagePlus className="size-6 text-accent" aria-hidden />
                    <span className="px-2 text-sm font-medium">{kind === 'before' ? 'Before' : 'After'}</span>
                    <span className="px-2 text-xs text-muted">{has(kind) ? 'Tap to replace' : 'Tap to add'}</span>
                  </>
                )}
              </label>
              {file && (
                <Button variant="secondary" onClick={() => { choose(kind, undefined); setCleared((n) => n + 1); }}>
                  Clear {kind} image
                </Button>
              )}
              {has(kind) && !file && (
                <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                  <input type="checkbox" className="size-4" checked={removed.includes(kind)}
                    onChange={(e) => setRemoved(e.target.checked ? [...removed, kind] : removed.filter((k) => k !== kind))} />
                  Remove current {kind} screenshot
                </label>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted">Optional. PNG, JPEG or WebP up to 5 MB. You can also drag in or paste a picture.</p>
    </Card>
  );
}
