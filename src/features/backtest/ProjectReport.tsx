// The report tab of a backtest project: where the results come from.
import { lazy, Suspense, useMemo } from 'react';
import Donut from '../../components/Donut';
import { signed } from '../../components/tradeViews';
import { Card, Empty, Spinner } from '../../components/ui';
import { computeStats, cumulativeR, groupRows } from '../../lib/stats';
import { useAuth } from '../auth';
import { tone } from '../records';
import type { Row } from './data';

const RChart = lazy(() => import('../RChart'));

function Breakdown({ title, rows, by, name }: { title: string; rows: Row[]; by: (r: Row) => string; name?: (key: string) => string }) {
  const groups = groupRows(rows, by);
  return (
    <Card title={title}>
      <ul className="divide-y divide-line">
        {groups.map(([key, list]) => {
          const s = computeStats(list);
          return (
            <li key={key} className="grid gap-1.5 py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">{(name?.(key) ?? key) || 'Not recorded'}</span>
                <span className={`shrink-0 font-semibold tabular-nums ${tone(s.netR)}`}>{signed(s.netR)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                <div className="h-full rounded-full bg-success" style={{ width: `${s.winRate ?? 0}%` }} />
              </div>
              <p className="text-xs text-muted">{s.total} {s.total === 1 ? 'trade' : 'trades'} · {s.winRate === null ? 'no results yet' : `${s.winRate}% won`}</p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default function ProjectReport({ rows, start }: { rows: Row[]; start: string }) {
  const { theme } = useAuth().profile!;
  const stats = useMemo(() => computeStats(rows), [rows]);
  // The curve begins at zero on the backtest's start date.
  const points = useMemo(() => {
    const curve = cumulativeR(rows);
    return curve.length && start < curve[0].time ? [{ time: start, value: 0 }, ...curve] : curve;
  }, [rows, start]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
      <Card title="Cumulative R" className="lg:col-span-2">
        {points.length ? <Suspense fallback={<Spinner />}><RChart points={points} theme={theme} /></Suspense>
          : <Empty>Add records to see the curve.</Empty>}
      </Card>
      <Card title="Outcomes">
        <Donut caption="records" slices={[
          { label: 'Wins', value: stats.wins, color: 'var(--success)' },
          { label: 'Losses', value: stats.losses, color: 'var(--danger)' },
          { label: 'Break-even', value: stats.breakeven, color: 'var(--warn)' },
        ]} />
      </Card>
      <Breakdown title="By scenario or setup" rows={rows} by={(r) => r.setup?.trim() ?? ''} />
      <Breakdown title="By session" rows={rows} by={(r) => r.session ?? ''} />
      <Breakdown title="Buy or sell" rows={rows} by={(r) => r.direction} name={(key) => (key === 'buy' ? 'Buy' : 'Sell')} />
    </div>
  );
}
