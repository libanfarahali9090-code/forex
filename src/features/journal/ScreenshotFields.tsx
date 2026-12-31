import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { Button, Card } from '../../components/ui';
import { checkImage, type Kind } from './data';

export const KINDS: Kind[] = ['before', 'after'];

function Preview({ file, alt }: { file: File; alt: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt={alt} className="max-h-48 w-full rounded-md border border-line object-contain" /> : null;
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
      <p className="mb-3 text-sm text-muted">Choose a file, drag it onto a box, or copy a screenshot and press Ctrl+V.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {KINDS.map((kind) => (
          <div key={kind} className="grid min-w-0 content-start gap-1.5 rounded-lg border border-dashed border-line p-3"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); choose(kind, e.dataTransfer.files[0]); }}>
            <label className="grid gap-1.5 text-sm font-medium">
              {kind === 'before' ? 'Before screenshot' : 'After screenshot'}
              <input key={cleared} type="file" accept="image/png,image/jpeg,image/webp"
                className="min-h-11 w-full min-w-0 text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9"
                onChange={(e) => choose(kind, e.target.files?.[0])} />
            </label>
            {files[kind] && (
              <>
                <Preview file={files[kind]} alt={`Selected ${kind} screenshot`} />
                <Button variant="secondary" className="justify-self-start" onClick={() => { choose(kind, undefined); setCleared((n) => n + 1); }}>
                  Clear {kind} image
                </Button>
              </>
            )}
            <p className="text-xs text-muted">PNG, JPEG or WebP, up to 5 MB.{has(kind) && ' A new image replaces the current one.'}</p>
            {has(kind) && !files[kind] && (
              <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                <input type="checkbox" className="size-4" checked={removed.includes(kind)}
                  onChange={(e) => setRemoved(e.target.checked ? [...removed, kind] : removed.filter((k) => k !== kind))} />
                Remove current {kind} screenshot
              </label>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
