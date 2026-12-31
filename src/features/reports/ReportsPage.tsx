import { NotebookPen, Scale, Target, TrendingUp } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, StatTile } from '../../components/ui';
import { spanRange, summarise, toCsv, type ReportRow, type Span } from '../../lib/report';
import { cumulativeR, todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';

const RChart = lazy(() => import('../RChart'));
const SPANS: [Span, string][] = [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly'], ['quarter', 'Quarterly'], ['year', 'Yearly'], ['custom', 'Custom']];
type Source = 'journal' | 'backtest';
type Person = { id: string; full_name: string; email: string };
const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);

/** Journal and historical figures come from different tables and are never combined. */
async function fetchRows(source: Source, owner: string, from: string, to: string): Promise<ReportRow[]> {
  const rows: ReportRow[] = [];
  const date = source === 'journal' ? 'trade_date' : 'historical_date';
  const columns = source === 'journal'
    ? 'owner_id, trade_date, created_at, instrument, direction, strategy, setup, result, r_multiple, rule_adherence, mistake_categories'
    : 'owner_id, historical_date, created_at, instrument, direction, setup, result, r_multiple, rule_adherence, backtest_projects(strategy)';
  for (let start = 0; ; start += 1000) {
    let query = supabase.from(source === 'journal' ? 'trades' : 'backtest_trades').select(columns);
    if (owner) query = query.eq('owner_id', owner);
    if (source === 'journal') query = query.is('archived_at', null);
    if (from) query = query.gte(date, from);
    if (to) query = query.lte(date, to);
    const { data, error } = await query.order(date).order('id').range(start, start + 999);
    if (error) throw error;
    rows.push(...(data as unknown as Record<string, unknown>[]).map((r) => (source === 'journal' ? r : {
      ...r,
      trade_date: r.historical_date,
      strategy: (r.backtest_projects as { strategy: string } | null)?.strategy ?? null,
      mistake_categories: [],
    }) as ReportRow));
    if (data.length < 1000) return rows;
  }
}

export default function ReportsPage() {
  const profile = useAuth().profile!;
  const admin = profile.role === 'admin';
  const [source, setSource] = useState<Source>('journal');
  const [span, setSpan] = useState<Span>('month');
  const [date, setDate] = useState(() => todayIn(profile.timezone));
  const [custom, setCustom] = useState(() => spanRange('month', todayIn(profile.timezone)));
  // '' means every account the database lets an administrator read.
  const [who, setWho] = useState(admin ? '' : profile.id);
  const [people, setPeople] = useState<Person[]>([]);
  const [data, setData] = useState<{ key: string; rows: ReportRow[] }>();
  const [error, setError] = useState('');
  const { from, to } = span === 'custom' ? custom : spanRange(span, date || todayIn(profile.timezone));
  const invalid = Boolean(from && to && from > to);
  const key = [source, who, from, to].join('|');

  useEffect(() => {
    if (!admin) return;
    void supabase.from('profiles').select('id, full_name, email').order('full_name').limit(1000)
      .then(({ data }) => setPeople((data as Person[] | null) ?? []));
  }, [admin]);

  useEffect(() => {
    if (invalid) return;
    let stale = false;
    fetchRows(source, who, from, to)
      .then((rows) => { if (!stale) { setError(''); setData({ key: [source, who, from, to].join('|'), rows }); } })
      .catch(() => { if (!stale) setError('Could not build this report.'); });
    return () => { stale = true; };
  }, [source, who, from, to, invalid]);

  const report = useMemo(() => summarise(data?.rows ?? []), [data]);
  const points = useMemo(() => cumulativeR(data?.rows ?? []), [data]);
  const name = (id: string) => people.find((p) => p.id === id)?.full_name || people.find((p) => p.id === id)?.email || profile.full_name;
  const byPerson = admin && !who ? [...new Set((data?.rows ?? []).map((r) => r.owner_id))]
    .map((id) => ({ name: name(id), ...summarise(data!.rows.filter((r) => r.owner_id === id)) })) : [];
  const title = `${source === 'journal' ? 'Trading journal' : 'Backtest (historical simulation)'} report`;
  const range = from === to ? formatDate(from) : `${from ? formatDate(from) : 'Start'} to ${to ? formatDate(to) : 'today'}`;
  const subject = who ? name(who) : 'All traders combined';
  const figures: [string, string | number][] = [
    ['Total records', report.total], ['Wins', report.wins], ['Losses', report.losses], ['Break-even', report.breakeven], ['Open', report.open],
    ['Win rate', show(report.winRate, '%')], ['Average R', show(report.averageR, 'R')], ['Profit factor', show(report.profitFactor)],
    ['Expectancy', show(report.expectancy, 'R')], ['Net R', `${report.netR}R`], ['Max drawdown', `${report.maxDrawdown}R`],
  ];

  function exportCsv() {
    const csv = toCsv([
      [title], ['For', subject], ['Period', range], [],
      ...figures, ['Rule adherence', show(report.adherence, '%')], [],
      ['Strategy', 'Records', 'Win rate %', 'Average R', 'Net R'],
      ...report.strategies.map((s) => [s.name, s.total, s.winRate, s.averageR, s.netR]), [],
      ['Mistake', 'Count'], ...report.mistakes, [],
      ['Date', 'Trader', 'Instrument', 'Direction', 'Strategy', 'Setup', 'Result', 'R', 'Followed rules'],
      ...data!.rows.map((r) => [r.trade_date, name(r.owner_id), r.instrument, r.direction, r.strategy, r.setup, r.result,
        r.r_multiple === null ? null : Number(r.r_multiple), r.rule_adherence === null ? '' : r.rule_adherence ? 'yes' : 'no']),
    ]);
    // The byte order mark keeps accented letters intact in Excel.
    const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `${source}-report-${from || 'all'}-to-${to || 'now'}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  }

  const ready = data?.key === key && !invalid;
  const table = (caption: string, head: string[], body: (string | number)[][]) => (
    <Card title={caption}>
      {body.length === 0 ? <Empty>Nothing to show for this period.</Empty> : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
          <table className="w-full text-sm">
            <thead className="border-b border-line text-left text-xs text-muted">
              <tr>{head.map((h) => <th key={h} scope="col" className="py-2 pr-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {body.map((r) => <tr key={String(r[0])}>{r.map((c, i) => <td key={i} className="py-2 pr-3 tabular-nums">{c}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );

  return (
    <>
      <PageHeader title="Performance Reports" action={(
        <div className="flex gap-2 print:hidden">
          <Button variant="secondary" disabled={!ready} onClick={exportCsv}>Export CSV</Button>
          <Button variant="secondary" disabled={!ready} onClick={() => window.print()}>Print or save PDF</Button>
        </div>
      )} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Card className="print:hidden">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Select label="Records" value={source} onChange={(e) => setSource(e.target.value as Source)}>
              <option value="journal">Trading journal</option><option value="backtest">Backtesting</option>
            </Select>
            <Select label="Report period" value={span} onChange={(e) => setSpan(e.target.value as Span)}>
              {SPANS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
            {span === 'custom' ? (
              <>
                <Input label="From" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                <Input label="To" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
              </>
            ) : <Input label="Date in period" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}
            {admin && (
              <Select label="Trader" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">All traders combined</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
              </Select>
            )}
          </div>
        </Card>
        <p className="text-sm text-muted">{title} · {subject} · {range}. Demo and historical records only.</p>
        <ErrorNote>{invalid ? 'The start date is after the end date.' : error}</ErrorNote>
        {!ready ? (!invalid && !error && <Spinner />) : (
          <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <StatTile label="Total records" value={report.total} icon={NotebookPen} />
              <StatTile label="Win rate" value={show(report.winRate, '%')} icon={Target} tone="info" />
              <StatTile label="Average R" value={show(report.averageR, 'R')} icon={Scale} tone="warn" />
              <StatTile label="Net R" value={`${report.netR}R`} icon={TrendingUp} tone={report.netR < 0 ? 'danger' : 'success'} />
            </div>
            <Card title="Figures">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {figures.slice(1).map(([l, v]) => (
                  <div key={l}><dt className="text-xs text-muted">{l}</dt><dd className="text-sm font-medium tabular-nums">{v}</dd></div>
                ))}
              </dl>
            </Card>
            <Card title="Cumulative R">
              {points.length ? <Suspense fallback={<Spinner />}><RChart points={points} theme={profile.theme} /></Suspense>
                : <Empty>No closed records with an R multiple in this period.</Empty>}
            </Card>
            {admin && !who && table('Traders', ['Trader', 'Records', 'Win rate', 'Average R', 'Net R'],
              byPerson.map((p) => [p.name, p.total, show(p.winRate, '%'), show(p.averageR, 'R'), `${p.netR}R`]))}
            {table('Strategy comparison', ['Strategy', 'Records', 'Win rate', 'Average R', 'Net R'],
              report.strategies.map((s) => [s.name, s.total, show(s.winRate, '%'), show(s.averageR, 'R'), `${s.netR}R`]))}
            <Card title="Rule adherence">
              <p className="text-sm">
                {report.judged ? `Rules followed on ${report.followed} of ${report.judged} records that were marked (${report.adherence}%).` : 'No records in this period are marked for rule adherence.'}
              </p>
            </Card>
            {source === 'journal' && table('Mistake categories', ['Mistake', 'Count'], report.mistakes)}
          </>
        )}
      </div>
    </>
  );
}
