// What the trader should see first: how today is going and what is still unfinished.
import { useEffect, useState } from 'react';
import { ArrowRight, Calculator } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signed } from '../components/tradeViews';
import { ErrorNote } from '../components/ui';
import { computeStats, todayIn, type StatRow } from '../lib/stats';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import type { Trade } from './journal/data';
import { tone } from './records';

type Open = Pick<Trade, 'id' | 'instrument' | 'direction' | 'trade_date'>;

export default function Today() {
  const profile = useAuth().profile!;
  const today = todayIn(profile.timezone);
  const [data, setData] = useState<{ rows: StatRow[]; open: Open[]; openTotal: number }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mine = () => supabase.from('trades');
    void Promise.all([
      mine().select('result, r_multiple, trade_date').eq('owner_id', profile.id).is('archived_at', null).eq('trade_date', today),
      mine().select('id, instrument, direction, trade_date', { count: 'exact' }).eq('owner_id', profile.id)
        .is('archived_at', null).eq('result', 'open').order('trade_date').limit(3),
    ]).then(([day, open]) => {
      if (day.error || open.error) return setFailed(true);
      setData({ rows: day.data as StatRow[], open: open.data as Open[], openTotal: open.count ?? 0 });
    });
  }, [profile.id, today]);

  if (failed) return <ErrorNote>Could not load today's records.</ErrorNote>;
  const stats = computeStats(data?.rows ?? []);
  const more = data ? data.openTotal - data.open.length : 0;

  return (
    <section aria-label="Today" className="grid rounded-xl border border-line bg-card shadow-card lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center">
      <div className="px-4 py-3 md:px-5">
        <h2 className="text-xs text-muted">Today</h2>
        <p className="flex items-baseline gap-2 whitespace-nowrap">
          <span className={`text-2xl font-semibold tabular-nums ${tone(stats.netR)}`}>{data ? signed(stats.netR) : '…'}</span>
          <span className="text-sm text-muted">{data && (stats.total === 0 ? 'nothing recorded yet' : `${stats.total} ${stats.total === 1 ? 'record' : 'records'}`)}</span>
        </p>
      </div>
      <div className="min-w-0 border-t border-line px-4 py-3 md:px-5 lg:border-t-0 lg:border-l">
        <h2 className="text-xs text-muted">{data && data.openTotal > 0 ? `Open records to finish (${data.openTotal})` : 'Open records'}</h2>
        {data && data.open.length === 0 ? <p className="py-1 text-sm">All records have a result.</p> : (
          <ul className="flex flex-wrap items-center gap-2 pt-1">
            {data?.open.map((t) => (
              <li key={t.id}>
                <Link to={`/journal/${t.id}/edit`} className="tap inline-flex items-center gap-2 rounded-lg border border-info/40 bg-info/10 px-3 py-1.5 text-sm hover:border-info">
                  <span className="font-medium">{t.instrument}</span>
                  <span className="text-muted capitalize">{t.direction}, {formatDate(t.trade_date)}</span>
                  <ArrowRight className="size-3.5 text-info" aria-hidden />
                </Link>
              </li>
            ))}
            {more > 0 && <li><Link to="/journal" className="tap text-sm text-accent">{more} more in the journal</Link></li>}
          </ul>
        )}
      </div>
      <div className="border-t border-line px-4 py-3 md:px-5 lg:border-t-0 lg:border-l">
        <Link to="/calculator" className="tap flex items-center gap-2 text-sm font-medium text-accent">
          <Calculator className="size-4" aria-hidden />Size your next trade
        </Link>
      </div>
    </section>
  );
}
