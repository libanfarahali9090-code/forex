import type { Dispatch, SetStateAction } from 'react';
import { Card } from '../../components/ui';
import { checkImage, type Kind } from './data';

export const KINDS: Kind[] = ['before', 'after'];

export function ScreenshotFields({ has, files, setFiles, removed, setRemoved, setError }: {
  has: (kind: Kind) => boolean;
  files: Partial<Record<Kind, File>>;
  setFiles: Dispatch<SetStateAction<Partial<Record<Kind, File>>>>;
  removed: Kind[];
  setRemoved: (kinds: Kind[]) => void;
  setError: (message: string) => void;
}) {
  return (
    <Card title="Screenshots">
      <div className="grid gap-4 md:grid-cols-2">
        {KINDS.map((kind) => (
          <div key={kind} className="grid min-w-0 content-start gap-1.5">
            <label className="grid gap-1.5 text-sm font-medium">
              {kind === 'before' ? 'Before screenshot' : 'After screenshot'}
              <input type="file" accept="image/png,image/jpeg,image/webp"
                className="min-h-11 w-full min-w-0 text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  const problem = file ? checkImage(file) : '';
                  setError(problem);
                  if (problem) e.target.value = '';
                  setFiles((old) => ({ ...old, [kind]: problem ? undefined : file }));
                }} />
            </label>
            <p className="text-xs text-muted">PNG, JPEG or WebP, up to 5 MB.{has(kind) && ' Choosing a file replaces the current one.'}</p>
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
