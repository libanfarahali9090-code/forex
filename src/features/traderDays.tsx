// The trader's month at a glance: what each day of the demo journal came to.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Panel } from '../components/dashboardParts';
import { MonthCalendar } from '../components/research';
import { signed } from '../components/tradeViews';
import { ErrorNote, Spinner } from '../components/ui';
import { computeStats, periodRange, todayIn } from '../lib/stats';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import type { Trade } from './journal/data';
import { ResultText } from './journal/JournalPage';
import { tone } from './records';

type Row = Pick<Trade, 'id' | 'instrument' | 'direction' | 'trade_date' | 'result' | 'r_multiple'>;

export default function TradingDays() {
  const profile = useAuth().profile!;
  const [month, setMonth] = useState(() => todayIn(profile.timezone).slice(0, 7));
  const [selected, setSelected] = useState('');
  const [data, setData] = useState<{ month: string; rows: Row[] }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    const { from, to } = periodRange('month', `${month}-01`);
    void supabase.from('trades').select('id, instrument, direction, trade_date, result, r_multiple')
      .eq('owner_id', profile.id).is('archived_at', null).gte('trade_date', from).lte('trade_date', to)
      .order('created_at').limit(1000)
      .then(({ data, error }) => {
        if (stale) return;
        setFailed(Boolean(error));
        setData({ month, rows: (data as Row[] | null) ?? [] });
      });
    return () => { stale = true; };
  }, [month, profile.id]);

  const rows = data?.month === month ? data.rows : [];
  const byDay = new Map<string, Row[]>();
  for (const t of rows) byDay.set(t.trade_date, [...(byDay.get(t.trade_date) ?? []), t]);
  const totals = [...byDay.values()].map((list) => computeStats(list).netR);
  const picked = byDay.get(selected) ?? [];

  const day = (date: string) => {
    const list = byDay.get(date);
    if (!list) return undefined;
    const { netR, open, total } = computeStats(list);
    const net = Math.round(netR * 10) / 10;
    const label = `${total} ${total === 1 ? 'record' : 'records'}, ${signed(netR)}`;
    if (open === total) return { text: 'open', tone: 'bg-info/12 text-info', label: `${label}, still open` };
    return {
      text: `${net > 0 ? '+' : ''}${net}`,
      tone: netR > 0 ? 'bg-success/15 text-success' : netR < 0 ? 'bg-danger/15 text-danger' : 'bg-bg text-muted',
      label,
    };
  };

  return (
    <Panel title="Trading days" note="Result of each day in R, demo journal">
      {failed && <ErrorNote>Could not load this month.</ErrorNote>}
      <MonthCalendar month={month} selected={selected} day={day}
        onMonth={(m) => { setMonth(m); setSelected(''); }} onSelect={setSelected} />
      <div className="mt-3 border-t border-line pt-3 text-sm" aria-live="polite">
        {data?.month !== month ? <Spinner /> : selected ? (
          picked.length === 0 ? <p className="text-muted">Nothing recorded on {formatDate(selected)}.</p> : (
            <ul className="divide-y divide-line">
              {picked.map((t) => (
                <li key={t.id}>
                  <Link to={`/journal/${t.id}`} className="tap flex justify-between gap-3 py-2 hover:text-accent">
                    <span>{t.instrument} <span className="text-muted capitalize">{t.direction}</span></span>
                    <ResultText trade={t} />
                  </Link>
                </li>
              ))}
            </ul>
          )
        ) : (
          <dl className="grid grid-cols-3 text-center">
            {([['Green days', String(totals.filter((n) => n > 0).length), 'text-success'],
              ['Red days', String(totals.filter((n) => n < 0).length), 'text-danger'],
              ['Month', signed(computeStats(rows).netR), tone(computeStats(rows).netR)]] as const).map(([label, value, color]) => (
              <div key={label}>
                <dd className={`text-base font-semibold tabular-nums ${color}`}>{value}</dd>
                <dt className="text-xs text-muted">{label}</dt>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Panel>
  );
}
