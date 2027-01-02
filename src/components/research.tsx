import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode, TextareaHTMLAttributes } from 'react';
import { useSearchParams } from 'react-router-dom';
import { periodRange, shiftMonth } from '../lib/stats';
import { Button } from './ui';

export const primaryLink = 'inline-flex h-11 items-center justify-center rounded-md bg-accent-btn px-4 text-sm font-medium text-on-accent md:h-9';
export const plainLink = 'inline-flex h-11 items-center justify-center rounded-md border border-line px-4 text-sm font-medium md:h-9';

/** Filters kept in the address, so back and reload preserve them. */
export function useQuery() {
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  function set(values: Record<string, string>) {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries({ page: '', ...values })) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  }
  return { get, set, key: params.toString() };
}

/** Characters with meaning in the API's filter syntax are removed from search text. */
export const searchTerm = (value: string) => value.replace(/[,()*%\\"]/g, ' ').trim();

export const Pager = ({ page, size, total, onPage }: { page: number; size: number; total: number; onPage: (p: number) => void }) =>
  total > size ? (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm">
      <Button variant="secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
      <span className="text-muted">Page {page + 1} of {Math.ceil(total / size)}</span>
      <Button variant="secondary" disabled={(page + 1) * size >= total} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  ) : null;

export const TextArea = ({ label, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) => (
  <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
    {label}
    <textarea rows={3} maxLength={5000} {...props}
      className="w-full rounded-md border border-line bg-bg-2 p-3 text-base font-normal md:text-sm" />
  </label>
);

export const Facts = ({ items }: { items: [string, ReactNode][] }) => (
  <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
    {items.map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="text-sm break-words">{value}</dd>
      </div>
    ))}
  </dl>
);

export type Mark = { date: string; strong?: boolean };

/** Month grid (weeks start Monday). Each day shows how many entries it has. */
export function MonthCalendar({ month, marks = [], selected, onMonth, onSelect, day }: {
  month: string; // YYYY-MM
  marks?: Mark[];
  selected: string;
  onMonth: (month: string) => void;
  onSelect: (date: string) => void;
  /** Draw a day yourself instead of counting entries. Cells stay short, for narrow columns. */
  day?: (date: string) => { text: string; tone: string; label: string } | undefined;
}) {
  const { to } = periodRange('month', `${month}-01`);
  const days = Number(to.slice(8));
  const lead = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const title = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01`));
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button variant="secondary" aria-label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))}><ChevronLeft className="size-4" /></Button>
        <h2 className="text-sm font-semibold">{title}</h2>
        <Button variant="secondary" aria-label="Next month" onClick={() => onMonth(shiftMonth(month, 1))}><ChevronRight className="size-4" /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} aria-hidden>{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          const found = marks.filter((m) => m.date === date);
          const strong = found.some((m) => m.strong);
          if (day) {
            const own = day(date);
            return (
              <button key={date} type="button" aria-pressed={selected === date} onClick={() => onSelect(selected === date ? '' : date)}
                aria-label={`${date}: ${own?.label ?? 'no records'}`}
                className={`flex h-12 min-w-0! flex-col items-center justify-center rounded-md border leading-tight tabular-nums ${selected === date ? 'border-accent' : 'border-line'} ${own?.tone ?? ''}`}>
                <span className={own ? 'text-muted' : 'text-text'}>{i + 1}</span>
                {own && <span className="text-[11px] font-semibold">{own.text}</span>}
              </button>
            );
          }
          return (
            <button key={date} type="button" aria-pressed={selected === date} onClick={() => onSelect(selected === date ? '' : date)}
              aria-label={`${date}: ${found.length} entries${strong ? ', includes high impact' : ''}`}
              className={`flex h-12 min-w-0! flex-col items-center justify-center rounded-md border md:h-16 ${selected === date ? 'border-accent' : strong ? 'border-danger' : 'border-line'}`}>
              <span className="text-text">{i + 1}</span>
              {found.length > 0 && <span className={`font-semibold ${strong ? 'text-danger' : 'text-accent'}`}>{found.length}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
