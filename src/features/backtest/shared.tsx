import { METRICS, STATUSES, type Analysis } from './data';

export const primaryLink = 'inline-flex h-11 items-center justify-center rounded-md bg-accent-btn px-4 text-sm font-medium text-on-accent md:h-9';
export const plainLink = 'inline-flex h-11 items-center justify-center rounded-md border border-line px-4 text-sm font-medium md:h-9';

const statusColor: Record<string, string> = {
  planned: 'bg-muted/15 text-muted', in_progress: 'border border-line text-text',
  completed: 'bg-success/15 text-success', archived: 'bg-muted/15 text-muted',
};

export const StatusChip = ({ status }: { status: string }) => (
  <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${statusColor[status]}`}>{STATUSES[status]}</span>
);

/** One column per item. Scrolls inside its own box on narrow screens, with the labels kept in view. */
export function CompareTable({ columns, label }: { columns: { key: string; title: string; analysis: Analysis }[]; label: string }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            <th scope="col" className="sticky left-0 bg-card py-2 pr-4 font-medium text-muted">Measure</th>
            {columns.map((c) => <th key={c.key} scope="col" className="min-w-28 py-2 pr-4 font-semibold">{c.title}</th>)}
          </tr>
        </thead>
        <tbody>
          {METRICS.map(([name, value]) => (
            <tr key={name} className="border-b border-line last:border-0">
              <th scope="row" className="sticky left-0 bg-card py-2 pr-4 text-left font-normal whitespace-nowrap text-muted">{name}</th>
              {columns.map((c) => <td key={c.key} className="py-2 pr-4 tabular-nums">{value(c.analysis)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
