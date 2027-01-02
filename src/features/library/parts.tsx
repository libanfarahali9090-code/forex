// Small pieces of the library pages.
import { Search } from 'lucide-react';

export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full min-w-0 rounded-xl border border-line bg-card pr-3 pl-9 text-base text-text shadow-card placeholder:text-muted md:text-sm" />
    </div>
  );
}

/** One row of tap-to-choose filters. It scrolls sideways rather than wrapping. */
export function Chips({ label, value, options, onChange }: {
  label: string; value: string; options: { value: string; label: string; count: number }[]; onChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-2 overflow-x-auto pb-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium whitespace-nowrap ${value === o.value ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-card text-muted hover:text-text'}`}>
          {o.label}<span className="text-xs tabular-nums opacity-70">{o.count}</span>
        </button>
      ))}
    </div>
  );
}

export const Bar = ({ value }: { value: number }) => (
  <span className="block h-1.5 overflow-hidden rounded-full bg-line/70" role="img" aria-label={`${value}% read`}>
    <span className="block h-full rounded-full bg-accent" style={{ width: `${value}%` }} />
  </span>
);

const COVERS = ['from-accent/35 to-info/20', 'from-info/35 to-accent/15', 'from-warn/35 to-danger/15', 'from-success/30 to-accent/15'];

/** A drawn cover for a book without a picture. The colour stays the same for the same book. */
export const PlainCover = ({ id, title }: { id: string; title: string }) => (
  <span aria-hidden className={`flex size-full items-center justify-center overflow-hidden bg-linear-to-br p-3 text-center ${COVERS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % COVERS.length]}`}>
    <span className="line-clamp-4 text-sm font-bold break-words text-text">{title}</span>
  </span>
);
