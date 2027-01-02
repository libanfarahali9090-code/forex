// The parts of the reports page that go beyond the figures of one kind of record.
import { BookMarked, BookOpen, ChevronDown, ChevronRight, LineChart, Plus, Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { signed } from '../../components/tradeViews';
import { Button, Card, Empty, ErrorNote, Spinner } from '../../components/ui';
import { simulate } from '../../lib/propfirm';
import { summarise } from '../../lib/report';
import { computeStats } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { accountOf, ACCOUNTS, STATUSES, type Account } from '../backtest/data';
import { VerdictChip } from '../backtest/prop';
import { fetchGoals, isDone, type Goal } from '../goals/data';
import { tone } from '../records';
import { fetchLab, fetchRows, type Row } from './data';
import { Curves, Form, Ring, Tile } from './visuals';

const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);
type Lab = Awaited<ReturnType<typeof fetchLab>> & { rows: Row[] };

/** Every project with all of its records, whatever period the report shows: a challenge is judged from its first trade. */
function useLab(owner: string) {
  const [data, setData] = useState<Lab & { owner: string }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    Promise.all([fetchLab(owner), fetchRows('backtest', owner, '', '')])
      .then(([lab, rows]) => { if (!stale) { setFailed(false); setData({ ...lab, rows, owner }); } })
      .catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [owner]);
  return { lab: data?.owner === owner ? data : undefined, failed };
}

export function Projects({ account, owner, name }: { account: Account; owner: string; name: (id: string) => string }) {
  const me = useAuth().profile!.id;
  const { lab, failed } = useLab(owner);
  const mine = lab?.projects.filter((p) => accountOf(p) === account) ?? [];
  return (
    <Card title={account === 'prop' ? 'Prop firm' : 'Personal'}>
      {failed ? <ErrorNote>Could not load the projects.</ErrorNote> : !lab ? <Spinner /> : !mine.length ? <Empty>No projects yet.</Empty> : (
        <>
          <ul className="grid gap-2">
            {mine.map((p) => {
              const rows = lab.rows.filter((r) => r.project_id === p.id);
              const s = computeStats(rows);
              const firm = lab.firms.find((f) => f.id === p.prop_firm_id);
              const outcome = firm ? simulate(firm, rows) : null;
              return (
                <li key={p.id} className="grid gap-2 rounded-xl border border-line p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      {p.owner_id === me ? <Link to={`/backtest/${p.id}`} className="tap block truncate font-semibold text-accent">{p.name}</Link>
                        : <span className="block truncate font-semibold">{p.name}</span>}
                      <p className="truncate text-xs text-muted">{owner ? p.instrument : name(p.owner_id)} · {STATUSES[p.status]}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`font-semibold tabular-nums ${tone(s.netR)}`}>{signed(s.netR)}</p>
                      <p className="text-xs text-muted">{show(s.winRate, '%')} won</p>
                    </div>
                  </div>
                  {account === 'prop' && (outcome ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2"><VerdictChip outcome={outcome} /><span className="truncate text-muted">{firm!.name}</span></span>
                      <span className="tabular-nums"><span className="font-semibold">${outcome.balance.toLocaleString('en-US')}</span><span className="text-muted"> of ${Number(firm!.account_size).toLocaleString('en-US')}</span></span>
                      {outcome.phases.at(-1)!.reason && <span className="w-full text-danger">{outcome.phases.at(-1)!.reason}</span>}
                    </div>
                  ) : <p className="border-t border-line pt-2 text-xs text-muted">Rules not available</p>)}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}

export function Records({ rows, name, showTrader, source }: { rows: Row[]; name: (id: string) => string; showTrader: boolean; source: 'journal' | 'backtest' }) {
  const me = useAuth().profile!.id;
  const [count, setCount] = useState(20);
  const newest = useMemo(() => [...rows].reverse(), [rows]);
  return (
    <Card title="All records in this period">
      <ul className="divide-y divide-line">
        {newest.slice(0, count).map((r) => {
          const line = (
            <>
              <span className="min-w-0">
                <span className="block truncate font-medium">{r.instrument} <span className="font-normal text-muted capitalize">{r.direction}</span></span>
                <span className="block truncate text-xs text-muted">{formatDate(r.trade_date)}{showTrader && ` · ${name(r.owner_id)}`}{r.strategy && ` · ${r.strategy}`}</span>
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${r.r_multiple === null ? 'text-muted' : tone(Number(r.r_multiple))}`}>
                {r.result === 'open' ? 'Open' : signed(r.r_multiple === null ? null : Number(r.r_multiple))}
              </span>
            </>
          );
          const to = source === 'journal' ? `/journal/${r.id}` : `/backtest/${r.project_id}/trades/${r.id}`;
          return (
            <li key={r.id}>
              {r.owner_id === me ? <Link to={to} className="flex justify-between gap-3 py-2.5 text-sm hover:text-accent">{line}</Link>
                : <div className="flex justify-between gap-3 py-2.5 text-sm">{line}</div>}
            </li>
          );
        })}
      </ul>
      {newest.length > count && (
        <div className="flex justify-center pt-3 print:hidden"><Button variant="secondary" onClick={() => setCount(count + 50)}>Show more ({newest.length - count} left)</Button></div>
      )}
    </Card>
  );
}

type Source = 'journal' | Account;
const TITLES: Record<Source, string> = { journal: 'Journal', ...ACCOUNTS };
const DOTS: Record<Source, string> = { journal: 'bg-info', personal: 'bg-accent', prop: 'bg-warn' };
const LINES: Record<Source, string> = { journal: 'var(--info)', personal: 'var(--accent)', prop: 'var(--warn)' };
type Other = { analyses: number; goals: Goal[]; books?: number; finished?: number; entries?: number };

/** Journal, personal account and prop firm side by side. They are compared, never added up. */
export function Overview({ owner, from, to, name, onOpen, onCsv }: {
  owner: string; from: string; to: string; name: (id: string) => string; onOpen: (s: Source) => void; onCsv: (rows: unknown[][] | undefined) => void;
}) {
  const profile = useAuth().profile!;
  const key = [owner, from, to].join('|');
  const [data, setData] = useState<{ key: string; sets: [Source, Row[]][] }>();
  const [other, setOther] = useState<Other & { key: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stale = false;
    Promise.all([fetchRows('journal', owner, from, to), fetchRows('backtest', owner, from, to)])
      .then(([journal, backtest]) => {
        if (stale) return;
        setFailed(false);
        setData({ key: [owner, from, to].join('|'), sets: [['journal', journal], ['personal', backtest.filter((r) => r.account === 'personal')], ['prop', backtest.filter((r) => r.account === 'prop')]] });
      })
      .catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [owner, from, to]);

  useEffect(() => {
    let stale = false;
    async function load(): Promise<Other> {
      let analyses = supabase.from('market_analyses').select('id', { count: 'exact', head: true });
      if (owner) analyses = analyses.eq('owner_id', owner);
      if (from) analyses = analyses.gte('analysis_date', from);
      if (to) analyses = analyses.lte('analysis_date', to);
      let goals: Goal[];
      if (owner) goals = await fetchGoals(owner);
      else {
        const all = await supabase.from('goals').select('*').limit(1000);
        if (all.error) throw all.error;
        goals = all.data as Goal[];
      }
      const a = await analyses;
      if (a.error) throw a.error;
      const result: Other = { analyses: a.count ?? 0, goals };
      // Reading and the personal journal are private, so they are only counted for oneself.
      if (owner === profile.id) {
        let entries = supabase.from('journal_entries').select('id', { count: 'exact', head: true }).eq('owner_id', owner);
        if (from) entries = entries.gte('entry_date', from);
        if (to) entries = entries.lte('entry_date', to);
        const [e, reading] = await Promise.all([entries, supabase.from('reading_progress').select('status').eq('owner_id', owner)]);
        if (e.error || reading.error) throw e.error ?? reading.error;
        result.entries = e.count ?? 0;
        result.books = reading.data.filter((r) => r.status === 'reading').length;
        result.finished = reading.data.filter((r) => r.status === 'completed').length;
      }
      return result;
    }
    load().then((o) => { if (!stale) setOther({ ...o, key: [owner, from, to].join('|') }); }).catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [owner, from, to, profile.id]);

  const columns = useMemo(() => (data?.key === key ? data.sets.map(([source, rows]) => ({ source, rows, s: summarise(rows) })) : undefined), [data, key]);
  const figures: [string, (s: ReturnType<typeof summarise>) => string][] = [
    ['Records', (s) => String(s.total)], ['Wins', (s) => String(s.wins)], ['Losses', (s) => String(s.losses)], ['Break-even', (s) => String(s.breakeven)],
    ['Win rate', (s) => show(s.winRate, '%')], ['Net R', (s) => signed(s.netR)], ['Average R', (s) => signed(s.averageR)],
    ['Profit factor', (s) => show(s.profitFactor)], ['Max drawdown', (s) => `${s.maxDrawdown}R`], ['Rules followed', (s) => show(s.adherence, '%')],
  ];

  useEffect(() => {
    onCsv(columns && [['', ...columns.map((c) => TITLES[c.source])], ...figures.map(([label, value]) => [label, ...columns.map((c) => value(c.s))])]);
    // The figures only change with the columns.
  }, [columns]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) return <ErrorNote>Could not build this report.</ErrorNote>;
  if (!columns) return <Spinner />;
  const done = other?.goals.filter((g) => isDone(g, profile.timezone)).length ?? 0;

  // The three are kept apart and never added together.
  const comparison = (
    <table className="w-full table-fixed text-xs sm:text-sm">
      <thead>
        <tr>
          <th className="pb-2" />
          {columns.map((c) => <th key={c.source} scope="col" className="pb-2 pl-1 text-right font-semibold">{TITLES[c.source]}</th>)}
        </tr>
      </thead>
      <tbody>
        {figures.map(([label, value]) => (
          <tr key={label} className="border-t border-line">
            <th scope="row" className="py-2 text-left font-normal text-muted">{label}</th>
            {columns.map((c) => <td key={c.source} className={`pl-1 text-right font-semibold break-words tabular-nums ${label === 'Net R' ? tone(c.s.netR) : ''}`}>{value(c.s)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <section aria-label="Accounts" className="grid gap-3 lg:grid-cols-3">
        {columns.map((c) => (
          <button key={c.source} type="button" onClick={() => onOpen(c.source)}
            className="grid min-w-0 content-start gap-3 rounded-2xl border border-line bg-card p-4 text-left shadow-card hover:border-accent">
            <span className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden className={`size-2.5 rounded-full ${DOTS[c.source]}`} />{TITLES[c.source]}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted print:hidden" aria-hidden />
            </span>
            {c.s.total ? (
              <>
                <span className="flex items-center justify-between gap-3">
                  <span className="grid min-w-0 gap-2">
                    <span className={`text-3xl font-bold tracking-tight tabular-nums ${tone(c.s.netR)}`}>{signed(c.s.netR)}</span>
                    <Form rows={c.rows} />
                  </span>
                  <Ring value={c.s.winRate} label="Win rate" size="size-[4.5rem]" />
                </span>
                <Curves series={[{ rows: c.rows, color: LINES[c.source] }]} className="h-12" />
                <span className="flex justify-between gap-2 text-xs text-muted">
                  <span><b className="text-text tabular-nums">{c.s.total}</b> {c.s.total === 1 ? 'record' : 'records'}</span>
                  <span>Factor <b className="text-text tabular-nums">{show(c.s.profitFactor)}</b></span>
                  <span>Drawdown <b className="text-text tabular-nums">{c.s.maxDrawdown}R</b></span>
                </span>
              </>
            ) : <span className="flex items-center gap-2 text-sm text-muted"><Plus className="size-4" aria-hidden />No records yet</span>}
          </button>
        ))}
      </section>
      {columns.filter((c) => c.s.total).length > 1 && (
        <Card title="Compare">
          <Curves series={columns.map((c) => ({ rows: c.rows, color: LINES[c.source] }))} className="h-40" />
          <ul className="mt-3 flex flex-wrap justify-center gap-4 text-xs">
            {columns.filter((c) => c.s.total).map((c) => (
              <li key={c.source} className="flex items-center gap-1.5">
                <span aria-hidden className={`size-2.5 rounded-full ${DOTS[c.source]}`} />{TITLES[c.source]}
                <b className={`tabular-nums ${tone(c.s.netR)}`}>{signed(c.s.netR)}</b>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <details className="group rounded-xl border border-line bg-card shadow-card print:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          All figures<ChevronDown className="size-5 shrink-0 text-muted group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-line p-4">{comparison}</div>
      </details>
      {/* A closed section does not print, so paper gets its own copy. */}
      <div className="hidden print:block">{comparison}</div>
      <Projects account="prop" owner={owner} name={name} />
      <Projects account="personal" owner={owner} name={name} />
      <section aria-label="Study">
        {!other || other.key !== key ? <Spinner /> : (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Tile icon={LineChart} label="Analyses" value={String(other.analyses)} />
            <Tile icon={Target} label="Goals done" value={`${done}/${other.goals.length}`} />
            {other.entries !== undefined && (
              <>
                <Tile icon={BookMarked} label="Journal entries" value={String(other.entries)} />
                <Tile icon={BookOpen} label="Books read" value={String(other.finished)} hint={`${other.books} being read`} />
              </>
            )}
          </div>
        )}
      </section>
    </>
  );
}
