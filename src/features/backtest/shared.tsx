import { Card } from '../../components/ui';
import { METRICS, type Analysis } from './data';

export const primaryLink = 'inline-flex h-11 items-center justify-center rounded-md bg-accent-btn px-4 text-sm font-medium text-white md:h-9';
export const plainLink = 'inline-flex h-11 items-center justify-center rounded-md border border-line px-4 text-sm font-medium md:h-9';

export const Tiles = ({ analysis }: { analysis: Analysis }) => (
  <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
    {METRICS.map(([label, value]) => (
      <Card key={label}>
        <p className="text-xs text-muted">{label}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{value(analysis)}</p>
      </Card>
    ))}
  </div>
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
