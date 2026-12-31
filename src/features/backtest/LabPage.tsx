import { NotebookPen, Plus, Scale, ShieldCheck, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Select, Spinner, StatTile } from '../../components/ui';
import { simulate } from '../../lib/propfirm';
import { groupRows, periodKey, type Grouping } from '../../lib/stats';
import { formatDate } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Sparkline, Tabs, tone } from '../records';
import { useFirms, VerdictChip } from './prop';
import { INSTRUMENTS } from '../journal/data';
import { analyse, fetchProjects, fetchRows, MONTHS, STATUSES, type Project, type Row } from './data';
import { CompareTable, plainLink, primaryLink, StatusChip } from './shared';

const MAX_COMPARE = 4;
const monthTitle = (key: string) => `${MONTHS[Number(key.slice(5)) - 1].slice(0, 3)} ${key.slice(0, 4)}`;

function Overview({ rows }: { rows: Row[] }) {
  const a = analyse(rows);
  const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatTile label="Historical records" value={a.total} icon={NotebookPen} />
      <StatTile label="Win rate" value={show(a.winRate, '%')} icon={Target} tone="info" />
      <StatTile label="Profit factor" value={show(a.profitFactor)} icon={Scale} tone="warn" />
      <StatTile label="Net R" value={`${a.netR}R`} icon={a.netR < 0 ? TrendingDown : TrendingUp} tone={a.netR < 0 ? 'danger' : 'success'} />
    </div>
  );
}

function Reports({ projects, rows }: { projects: Project[]; rows: Row[] }) {
  const [grouping, setGrouping] = useState<Grouping>('month');
  const strategyOf = new Map(projects.map((p) => [p.id, p.strategy]));
  const periods = groupRows(rows, (r) => periodKey(r.trade_date, grouping));
  const strategies = groupRows(rows, (r) => strategyOf.get(r.project_id)!);

  if (!rows.length) return <Card><Empty>No historical records match these filters.</Empty></Card>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Overview rows={rows} />
      <Card title="Performance by period">
        <div className="mb-3 max-w-xs">
          <Select label="Report type" value={grouping} onChange={(e) => setGrouping(e.target.value as Grouping)}>
            <option value="month">Monthly</option>
            <option value="quarter">Quarterly</option>
            <option value="year">Annual</option>
          </Select>
        </div>
        <CompareTable label="Performance by period" columns={periods.map(([key, list]) => ({
          key, title: grouping === 'month' ? monthTitle(key) : key, analysis: analyse(list),
        }))} />
      </Card>
      <Card title="Strategy comparison">
        <CompareTable label="Strategy comparison" columns={strategies.map(([key, list]) => ({ key, title: key, analysis: analyse(list) }))} />
      </Card>
    </div>
  );
}

export default function LabPage() {
  const profile = useAuth().profile!;
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  const view = get('view') === 'reports' ? 'reports' : 'projects';
  const [data, setData] = useState<{ projects: Project[]; rows: Row[] }>();
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const { firms } = useFirms(profile.id);

  useEffect(() => {
    let stale = false;
    Promise.all([fetchProjects(profile.id), fetchRows(profile.id)])
      .then(([projects, rows]) => { if (!stale) setData({ projects, rows }); })
      .catch(() => { if (!stale) setError('Could not load your backtesting projects.'); });
    return () => { stale = true; };
  }, [profile.id]);

  function set(name: string, value: string) {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Backtesting Laboratory</h1>
        <p className="text-sm text-muted">Historical simulation, kept separate from your trading journal.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/backtest/propfirms" className={`${plainLink} gap-2`}><ShieldCheck className="size-4" aria-hidden />Prop firm rules</Link>
        <Link to="/backtest/new" className={`${primaryLink} gap-2`}><Plus className="size-4" aria-hidden />New project</Link>
      </div>
    </div>
  );
  if (!data) return <>{header}{error ? <ErrorNote>{error}</ErrorNote> : <Spinner />}</>;

  const projects = data.projects.filter((p) =>
    (!get('year') || String(p.year) === get('year')) &&
    (!get('instrument') || p.instrument === get('instrument')) &&
    (!get('strategy') || p.strategy === get('strategy')) &&
    (!get('status') || p.status === get('status')));
  const ids = new Set(projects.map((p) => p.id));
  const rows = data.rows.filter((r) => ids.has(r.project_id));
  const byProject = new Map(groupRows(rows, (r) => r.project_id));
  const years = [...new Set(data.projects.map((p) => String(p.year)))];
  const strategies = [...new Set(data.projects.map((p) => p.strategy))].sort();
  const compared = data.projects.filter((p) => selected.includes(p.id));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {header}
      <div>
        <Tabs label="Laboratory view" value={view} options={[['projects', 'Projects'], ['reports', 'Reports']]}
          onChange={(v) => set('view', v === 'reports' ? v : '')} />
      </div>
      <Card>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select label="Year" value={get('year')} onChange={(e) => set('year', e.target.value)}>
            <option value="">All</option>{years.map((y) => <option key={y}>{y}</option>)}
          </Select>
          <Select label="Instrument" value={get('instrument')} onChange={(e) => set('instrument', e.target.value)}>
            <option value="">All</option>{INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}
          </Select>
          <Select label="Strategy" value={get('strategy')} onChange={(e) => set('strategy', e.target.value)}>
            <option value="">All</option>{strategies.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Select label="Status" value={get('status')} onChange={(e) => set('status', e.target.value)}>
            <option value="">All</option>{Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
      </Card>

      {view === 'reports' ? <Reports projects={data.projects} rows={rows} /> : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {rows.length > 0 && <Overview rows={rows} />}
          {compared.length >= 2 && (
            <Card title="Project comparison">
              <CompareTable label="Project comparison" columns={compared.map((p) => ({
                key: p.id, title: p.name, analysis: analyse(data.rows.filter((r) => r.project_id === p.id)),
              }))} />
              <Button variant="secondary" className="mt-3" onClick={() => setSelected([])}>Clear comparison</Button>
            </Card>
          )}
          {projects.length === 0 ? (
            <Card><Empty>{data.projects.length ? 'No projects match these filters.' : 'No projects yet. Create one to start recording historical trades.'}</Empty></Card>
          ) : (
            <>
              <p className="text-xs text-muted">Tick two to four projects to compare them.</p>
              {groupRows(projects, (p) => `${p.year}-${String(p.month ?? 0).padStart(2, '0')}`).reverse().map(([key, list]) => {
                const month = Number(key.slice(5));
                return (
                  <section key={key}>
                    <h2 className="mb-2 text-sm font-semibold text-muted">
                      {month ? `${MONTHS[month - 1]} ${key.slice(0, 4)}` : `${key.slice(0, 4)}, several months`}
                    </h2>
                    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {list.map((p) => {
                        const projectRows = byProject.get(p.id) ?? [];
                        const a = analyse(projectRows);
                        const checked = selected.includes(p.id);
                        const firm = firms?.find((f) => f.id === p.prop_firm_id);
                        return (
                          <li key={p.id} className={`flex min-w-0 flex-col rounded-xl border bg-card shadow-card ${checked ? 'border-accent' : 'border-line'}`}>
                            <Link to={`/backtest/${p.id}`} className="grid flex-1 content-start gap-3 rounded-t-xl p-4 hover:bg-bg-2">
                              <span className="min-w-0">
                                <span className="flex items-start justify-between gap-2">
                                  <span className="truncate font-semibold">{p.name}</span><StatusChip status={p.status} />
                                </span>
                                <span className="block truncate text-xs text-muted">{p.instrument}, {p.strategy}</span>
                                <span className="block truncate text-xs text-muted">{formatDate(p.start_date)} to {formatDate(p.end_date)}</span>
                              </span>
                              <Sparkline rows={projectRows} className="h-14 w-full" />
                              <span className="grid grid-cols-3 gap-2">
                                {[['Records', String(a.total), ''], ['Win rate', a.winRate === null ? '—' : `${a.winRate}%`, ''], ['Net R', `${a.netR}R`, tone(a.netR)]].map(([name, value, color]) => (
                                  <span key={name}>
                                    <span className="block text-xs text-muted">{name}</span>
                                    <span className={`block text-base font-semibold tabular-nums ${color}`}>{value}</span>
                                  </span>
                                ))}
                              </span>
                            </Link>
                            <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-1">
                              <label className="flex min-h-11 items-center gap-2 text-xs text-muted md:min-h-9">
                                <input type="checkbox" className="size-4 accent-accent" checked={checked}
                                  disabled={!checked && selected.length >= MAX_COMPARE} aria-label={`Compare ${p.name}`}
                                  onChange={(e) => setSelected(e.target.checked ? [...selected, p.id] : selected.filter((i) => i !== p.id))} />
                                Compare
                              </label>
                              {firm ? (
                                <span className="flex min-w-0 items-center gap-2">
                                  <span className="truncate text-xs text-muted">{firm.name}</span><VerdictChip outcome={simulate(firm, projectRows)} />
                                </span>
                              ) : <span className="text-xs text-muted">No prop firm test</span>}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
