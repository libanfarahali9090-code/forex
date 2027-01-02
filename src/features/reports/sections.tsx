// The parts of the reports page that go beyond the figures of one kind of record.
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
    <Card title={account === 'prop' ? 'Prop firm challenges' : 'Personal account projects'}>
      {failed ? <ErrorNote>Could not load the projects.</ErrorNote> : !lab ? <Spinner /> : !mine.length ? <Empty>No projects yet.</Empty> : (
        <>
          <p className="mb-2 text-xs text-muted">Each project from its first record, whatever period is chosen above.</p>
          <ul className="divide-y divide-line">
            {mine.map((p) => {
              const rows = lab.rows.filter((r) => r.project_id === p.id);
              const s = computeStats(rows);
              const firm = lab.firms.find((f) => f.id === p.prop_firm_id);
              const outcome = firm ? simulate(firm, rows) : null;
              return (
                <li key={p.id} className="grid gap-1 py-3 text-sm last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {p.owner_id === me ? <Link to={`/backtest/${p.id}`} className="tap min-w-0 truncate font-medium text-accent">{p.name}</Link>
                      : <span className="min-w-0 truncate font-medium">{p.name}</span>}
                    <span className={`font-semibold tabular-nums ${tone(s.netR)}`}>{signed(s.netR)}</span>
                  </div>
                  <p className="text-xs text-muted">
                    {owner ? '' : `${name(p.owner_id)} · `}{p.instrument} · {p.strategy} · {STATUSES[p.status]} · {s.total} {s.total === 1 ? 'record' : 'records'} · win rate {show(s.winRate, '%')}
                  </p>
                  {account === 'prop' && (outcome ? (
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <VerdictChip outcome={outcome} />
                      {firm!.name} · balance ${outcome.balance.toLocaleString('en-US')} on a ${Number(firm!.account_size).toLocaleString('en-US')} account
                      {outcome.phases.at(-1)!.reason && <span className="text-danger">{outcome.phases.at(-1)!.reason}</span>}
                    </p>
                  ) : <p className="text-xs text-muted">This trader’s rule set cannot be read, so the challenge is not judged.</p>)}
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

  const columns = useMemo(() => (data?.key === key ? data.sets.map(([source, rows]) => ({ source, s: summarise(rows) })) : undefined), [data, key]);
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

  return (
    <>
      <Card title="Side by side">
        <table className="w-full table-fixed text-xs sm:text-sm">
          <thead>
            <tr>
              <th className="pb-2" />
              {columns.map((c) => (
                <th key={c.source} scope="col" className="pb-2 pl-1 text-right">
                  <button type="button" onClick={() => onOpen(c.source)} className="tap font-semibold text-accent">{TITLES[c.source]}</button>
                </th>
              ))}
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
        <p className="mt-3 text-xs text-muted">Tap a heading for its full report. The three are kept apart and never added together.</p>
      </Card>
      <Projects account="prop" owner={owner} name={name} />
      <Projects account="personal" owner={owner} name={name} />
      <Card title="Study and progress">
        {!other || other.key !== key ? <Spinner /> : (
          <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[['Market analyses', String(other.analyses)], ['Goals completed', `${done} of ${other.goals.length}`],
              ...(other.entries === undefined ? [] : [['Personal journal entries', String(other.entries)], ['Books reading / finished', `${other.books} / ${other.finished}`]])].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-lg bg-bg p-3">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {owner !== profile.id && <p className="mt-2 text-xs text-muted">Personal journals and reading notes are private and are not reported.</p>}
      </Card>
    </>
  );
}
