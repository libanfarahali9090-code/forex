import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CircleDot, Download, Flame, Printer, Scale, Snowflake, TrendingDown, TrendingUp, Trophy, Waves } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import Donut from '../../components/Donut';
import { signed } from '../../components/tradeViews';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner } from '../../components/ui';
import { highlights, neighbour, spanRange, summarise, toCsv, type ReportRow, type Span } from '../../lib/report';
import { computeStats, cumulativeR, groupRows, todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { tone } from '../records';
import { fetchRows, type Row } from './data';
import { Overview, Projects, Records } from './sections';
import { DayCalendar, Form, Ring, Tile } from './visuals';

const RChart = lazy(() => import('../RChart'));
const SPANS: [Span, string][] = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year'], ['all', 'All'], ['custom', 'Custom']];
type Group = 'strategy' | 'instrument' | 'weekday' | 'direction' | 'month' | 'trader';
const GROUPS: [Group, string][] = [['strategy', 'Strategy'], ['instrument', 'Pair'], ['weekday', 'Weekday'], ['direction', 'Buy or sell'], ['month', 'Monthly']];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const monthName = (key: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${key}-01`));
const TABS: Record<Source, string> = { overview: 'Overview', journal: 'Journal', personal: 'Personal', prop: 'Prop firm' };
const SPAN_NAMES: Partial<Record<Span, string>> = { all: 'All time', custom: 'Custom dates' };
const chip = (on: boolean) => `h-10 shrink-0 rounded-lg px-3 text-sm font-medium whitespace-nowrap md:h-8 ${on ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`;
type Source = 'overview' | 'journal' | 'personal' | 'prop';
const SOURCES: [Source, string, string][] = [
  ['overview', 'Overview', 'Overview'], ['journal', 'Journal', 'Trading journal'],
  ['personal', 'Personal account', 'Personal account backtest (historical simulation)'], ['prop', 'Prop firm', 'Prop firm backtest (historical simulation)'],
];
/** One kind of record only. Personal account and prop firm backtests are kept apart too. */
async function fetchSource(source: Source, owner: string, from: string, to: string): Promise<Row[]> {
  if (source === 'overview') return [];
  if (source === 'journal') return fetchRows('journal', owner, from, to);
  return (await fetchRows('backtest', owner, from, to)).filter((r) => r.account === source);
}
type Person = { id: string; full_name: string; email: string };
const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);
const difference = (n: number) => `${n > 0 ? '+' : ''}${Math.round(n * 100) / 100}`;

export default function ReportsPage() {
  const profile = useAuth().profile!;
  const admin = profile.role === 'admin';
  const [source, setSource] = useState<Source>('overview');
  const [span, setSpan] = useState<Span>('all');
  const [date, setDate] = useState(() => todayIn(profile.timezone));
  const [custom, setCustom] = useState(() => spanRange('month', todayIn(profile.timezone)));
  // '' means every account the database lets an administrator read.
  const [who, setWho] = useState(admin ? '' : profile.id);
  const [people, setPeople] = useState<Person[]>([]);
  const [data, setData] = useState<{ key: string; rows: Row[] }>();
  const [overviewCsv, setOverviewCsv] = useState<unknown[][]>();
  const [error, setError] = useState('');
  const [group, setGroup] = useState<Group>('strategy');
  const { from, to } = span === 'custom' ? custom : spanRange(span, date || todayIn(profile.timezone));
  const steps = span !== 'custom' && span !== 'all';
  // The period just before, for the comparison.
  const before = steps ? spanRange(span, neighbour({ from, to }, -1)) : null;
  const beforeFrom = before?.from ?? '';
  const beforeTo = before?.to ?? '';
  const [previous, setPrevious] = useState<{ key: string; rows: ReportRow[] }>();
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
    fetchSource(source, who, from, to)
      .then((rows) => { if (!stale) { setError(''); setData({ key: [source, who, from, to].join('|'), rows }); } })
      .catch(() => { if (!stale) setError('Could not build this report.'); });
    return () => { stale = true; };
  }, [source, who, from, to, invalid]);

  const beforeKey = [source, who, beforeFrom, beforeTo].join('|');
  useEffect(() => {
    if (!beforeFrom) return;
    let stale = false;
    // The comparison is an extra: the report stands without it.
    fetchSource(source, who, beforeFrom, beforeTo)
      .then((rows) => { if (!stale) setPrevious({ key: [source, who, beforeFrom, beforeTo].join('|'), rows }); })
      .catch(() => {});
    return () => { stale = true; };
  }, [source, who, beforeFrom, beforeTo]);

  const report = useMemo(() => summarise(data?.rows ?? []), [data]);
  const points = useMemo(() => cumulativeR(data?.rows ?? []), [data]);
  const name = (id: string) => people.find((p) => p.id === id)?.full_name || people.find((p) => p.id === id)?.email || profile.full_name;
  const title = `${SOURCES.find(([value]) => value === source)![2]} report`;
  const range = span === 'all' ? 'All time' : from === to ? formatDate(from) : `${from ? formatDate(from) : 'Start'} to ${to ? formatDate(to) : 'today'}`;
  const heading = span === 'month' ? monthName(from.slice(0, 7)) : span === 'year' ? from.slice(0, 4)
    : span === 'quarter' ? `Q${Math.ceil(Number(from.slice(5, 7)) / 3)} ${from.slice(0, 4)}` : range;
  const subject = who ? name(who) : 'All traders combined';
  const figures: [string, string | number][] = [
    ['Total records', report.total], ['Wins', report.wins], ['Losses', report.losses], ['Break-even', report.breakeven], ['Open', report.open],
    ['Win rate', show(report.winRate, '%')], ['Average R', show(report.averageR, 'R')], ['Profit factor', show(report.profitFactor)],
    ['Expectancy', show(report.expectancy, 'R')], ['Net R', `${report.netR}R`], ['Max drawdown', `${report.maxDrawdown}R`],
  ];

  function exportCsv() {
    const csv = toCsv(source === 'overview' ? [[title], ['For', subject], ['Period', range], [], ...overviewCsv!] : [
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
  const exportable = source === 'overview' ? Boolean(overviewCsv) && !invalid : ready;
  const marks = useMemo(() => highlights(data?.rows ?? []), [data]);
  const earlier = before && previous?.key === beforeKey && previous.rows.length ? summarise(previous.rows) : null;
  const groupKey: Record<Group, (r: ReportRow) => string> = {
    strategy: (r) => r.strategy?.trim() || 'No strategy',
    instrument: (r) => r.instrument,
    weekday: (r) => String((new Date(`${r.trade_date}T00:00:00Z`).getUTCDay() + 6) % 7),
    direction: (r) => (r.direction === 'buy' ? 'Buy' : 'Sell'),
    month: (r) => r.trade_date.slice(0, 7),
    trader: (r) => r.owner_id,
  };
  const allTraders = admin && !who;
  const shown: Group = group === 'trader' && !allTraders ? 'strategy' : group;
  const label = (k: string) => (shown === 'weekday' ? WEEKDAYS[Number(k)] : shown === 'month' ? monthName(k) : shown === 'trader' ? name(k) : k);
  const groups = groupRows(data?.rows ?? [], groupKey[shown]).map(([k, list]) => ({ key: k, ...computeStats(list) }));
  // Days and months read in time order; everything else best first.
  if (shown !== 'weekday' && shown !== 'month') groups.sort((a, b) => b.netR - a.netR);
  const widest = Math.max(1, ...groups.map((g) => Math.abs(g.netR)));

  const change = (by: number, unit: string) => {
    const Icon = by < 0 ? ArrowDown : ArrowUp;
    return (
      <span className={`inline-flex items-center gap-1 rounded-full bg-bg px-2.5 py-1 tabular-nums ${tone(by)}`}>
        <Icon className="size-3" aria-hidden />{difference(by)}{unit}
      </span>
    );
  };
  const record = (t: ReportRow | null) => (t ? `${t.instrument} · ${formatDate(t.trade_date)}` : 'None in this period');

  return (
    <>
      <PageHeader title="Reports" action={(
        <div className="flex gap-2 print:hidden">
          <Button variant="secondary" aria-label="Download CSV" disabled={!exportable} onClick={exportCsv}><Download className="size-4" aria-hidden />CSV</Button>
          <Button variant="secondary" aria-label="Save as PDF" disabled={!exportable} onClick={() => window.print()}><Printer className="size-4" aria-hidden />PDF</Button>
        </div>
      )} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <section aria-label="Report filters" className="grid gap-3 print:hidden">
          <div className="grid grid-cols-4 border-b border-line sm:flex sm:gap-6" role="group" aria-label="Records">
            {SOURCES.map(([value]) => (
              <button key={value} type="button" aria-pressed={source === value} onClick={() => setSource(value)}
                className={`-mb-px h-11 border-b-2 px-1 text-sm font-semibold whitespace-nowrap ${source === value ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-text'}`}>
                {TABS[value]}
              </button>
            ))}
          </div>
          <div className={`grid gap-3 sm:max-w-md ${admin ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Select label="Period" value={span} onChange={(e) => setSpan(e.target.value as Span)}>
              {SPANS.map(([value, text]) => <option key={value} value={value}>{SPAN_NAMES[value] ?? text}</option>)}
            </Select>
            {admin && (
              <Select label="Trader" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="">All traders</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.full_name || p.email}</option>)}
              </Select>
            )}
          </div>
          {steps && (
            <div className="flex items-center gap-2">
              <Button variant="secondary" aria-label="Previous period" onClick={() => setDate(neighbour({ from, to }, -1))}><ChevronLeft className="size-4" aria-hidden /></Button>
              <p className="min-w-0 flex-1 text-center text-sm font-semibold" aria-live="polite">{heading}</p>
              <Button variant="secondary" aria-label="Next period" onClick={() => setDate(neighbour({ from, to }, 1))}><ChevronRight className="size-4" aria-hidden /></Button>
            </div>
          )}
          {span === 'custom' && (
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <Input label="From" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
              <Input label="To" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            </div>
          )}
        </section>
        {/* On screen the tabs and lists already say this; paper needs it written. */}
        <p className="hidden text-xs text-muted print:block">{title} · {subject} · {range}. Demo and historical records only.</p>
        <ErrorNote>{invalid ? 'The start date is after the end date.' : error}</ErrorNote>
        {source === 'overview' ? !invalid && (
          <Overview owner={who} from={from} to={to} name={name} onOpen={setSource} onCsv={setOverviewCsv} />
        ) : !ready ? (!invalid && !error && <Spinner />) : !report.total ? (
          <Card>
            <Empty>No records in this period.</Empty>
            {span !== 'all' && <div className="flex justify-center pb-4"><Button variant="secondary" onClick={() => setSpan('all')}>Show all time</Button></div>}
          </Card>
        ) : (
          <>
            <section aria-label="Results" className="grid gap-3 rounded-2xl border border-line bg-card p-4 shadow-card">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-4xl font-bold tracking-tight tabular-nums ${tone(report.netR)}`}>{signed(report.netR)}</p>
                  <p className="text-xs text-muted">{report.total} {report.total === 1 ? 'record' : 'records'}</p>
                </div>
                <Ring value={report.winRate} label="Win rate" size="size-20" />
              </div>
              <Form rows={data!.rows} />
              {earlier && (
                <p className="flex flex-wrap gap-2 text-xs font-semibold">
                  {change(report.netR - earlier.netR, 'R')}
                  {report.winRate !== null && earlier.winRate !== null && change(report.winRate - earlier.winRate, '% won')}
                  <span className="self-center font-normal text-muted">vs before</span>
                </p>
              )}
            </section>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              <Tile icon={Trophy} label="Best" color="text-success" value={marks.best ? signed(Number(marks.best.r_multiple)) : '—'} hint={record(marks.best)} />
              <Tile icon={TrendingDown} label="Worst" color="text-danger" value={marks.worst ? signed(Number(marks.worst.r_multiple)) : '—'} hint={record(marks.worst)} />
              <Tile icon={Flame} label="Win streak" value={String(marks.winStreak)} />
              <Tile icon={Snowflake} label="Loss streak" value={String(marks.lossStreak)} />
              <Tile icon={Scale} label="Factor" value={show(report.profitFactor)} />
              <Tile icon={TrendingUp} label="Average" value={signed(report.averageR)} />
              <Tile icon={Waves} label="Drawdown" value={`${report.maxDrawdown}R`} />
              <Tile icon={CircleDot} label="Open" value={String(report.open)} />
            </div>
            <Card title="Trading days"><DayCalendar rows={data!.rows} /></Card>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-3">
              <Card title="Cumulative R" className="xl:col-span-2">
                {points.length ? <Suspense fallback={<Spinner />}><RChart points={points} theme={profile.theme} /></Suspense>
                  : <Empty>No closed records with an R multiple in this period.</Empty>}
              </Card>
              <Card title="Outcomes">
                <Donut caption="records" slices={[
                  { label: 'Wins', value: report.wins, color: 'var(--success)' },
                  { label: 'Losses', value: report.losses, color: 'var(--danger)' },
                  { label: 'Break-even', value: report.breakeven, color: 'var(--warn)' },
                  { label: 'Open', value: report.open, color: 'var(--info)' },
                ]} />
              </Card>
            </div>
            <Card title="Results by">
              <div className="mb-3 flex flex-wrap gap-1 rounded-xl bg-bg p-1 print:hidden" role="group" aria-label="Group results by">
                {[...GROUPS, ...(allTraders ? [['trader', 'Trader'] as [Group, string]] : [])].map(([value, text]) => (
                  <button key={value} type="button" aria-pressed={shown === value} onClick={() => setGroup(value)} className={chip(shown === value)}>{text}</button>
                ))}
              </div>
              <ul className="divide-y divide-line">
                {groups.map((g) => (
                  <li key={g.key} className="grid gap-1.5 py-3 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate font-medium">{label(g.key)}</span>
                      <span className={`shrink-0 font-semibold tabular-nums ${tone(g.netR)}`}>{signed(g.netR)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-line/60" aria-hidden>
                      <div className={`h-full rounded-full ${g.netR < 0 ? 'bg-danger' : 'bg-success'}`} style={{ width: `${(Math.abs(g.netR) / widest) * 100}%` }} />
                    </div>
                    <p className="text-xs text-muted">{g.total} {g.total === 1 ? 'record' : 'records'} · {show(g.winRate, '%')} won</p>
                  </li>
                ))}
              </ul>
            </Card>
            <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-4 ${source === 'journal' ? 'lg:grid-cols-2' : ''}`}>
              <Card title="Rules followed">
                {report.judged ? (
                  <div className="flex items-center gap-4">
                    <span className="text-3xl font-semibold tabular-nums">{report.adherence}%</span>
                    <div className="h-3 flex-1 overflow-hidden rounded-full bg-line/60" aria-hidden>
                      <div className="h-full rounded-full bg-accent" style={{ width: `${report.adherence}%` }} />
                    </div>
                    <span className="text-sm text-muted tabular-nums">{report.followed}/{report.judged}</span>
                  </div>
                ) : <Empty>Not marked yet.</Empty>}
              </Card>
              {source === 'journal' && (
                <Card title="Mistakes">
                  {!report.mistakes.length ? <Empty>No mistakes recorded in this period.</Empty> : (
                    <ul className="grid gap-3">
                      {report.mistakes.map(([text, count]) => (
                        <li key={text} className="grid gap-1.5">
                          <div className="flex justify-between gap-3 text-sm"><span className="min-w-0 truncate">{text}</span><span className="font-semibold tabular-nums">{count}</span></div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-line/60" aria-hidden>
                            <div className="h-full rounded-full bg-warn" style={{ width: `${(count / report.mistakes[0][1]) * 100}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              )}
            </div>
            <Records key={key} rows={data!.rows} name={name} showTrader={allTraders} source={source === 'journal' ? 'journal' : 'backtest'} />
          </>
        )}
        {(source === 'personal' || source === 'prop') && !invalid && <Projects account={source} owner={who} name={name} />}
      </div>
    </>
  );
}
