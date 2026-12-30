import { ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Select, Spinner } from '../../components/ui';
import { groupRows, periodKey, type Grouping } from '../../lib/stats';
import { formatDate } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Sparkline, Summary, Tabs, tone } from '../records';
import { INSTRUMENTS } from '../journal/data';
import { analyse, fetchProjects, fetchRows, MONTHS, STATUSES, type Project, type Row } from './data';
import { CompareTable, primaryLink, StatusChip } from './shared';

const MAX_COMPARE = 4;
const monthTitle = (key: string) => `${MONTHS[Number(key.slice(5)) - 1].slice(0, 3)} ${key.slice(0, 4)}`;

function Reports({ projects, rows }: { projects: Project[]; rows: Row[] }) {
  const [grouping, setGrouping] = useState<Grouping>('month');
  const strategyOf = new Map(projects.map((p) => [p.id, p.strategy]));
  const periods = groupRows(rows, (r) => periodKey(r.trade_date, grouping));
  const strategies = groupRows(rows, (r) => strategyOf.get(r.project_id)!);

  if (!rows.length) return <Card><Empty>No historical records match these filters.</Empty></Card>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Summary figures={analyse(rows)} />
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
      <Link to="/backtest/new" className={`${primaryLink} gap-2`}><Plus className="size-4" aria-hidden />New project</Link>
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
          {rows.length > 0 && <Summary figures={analyse(rows)} />}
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
                  <section key={key} className="overflow-hidden rounded-lg border border-line bg-card">
                    <h2 className="border-b border-line bg-bg-2 px-4 py-2.5 text-sm font-semibold">
                      {month ? `${MONTHS[month - 1]} ${key.slice(0, 4)}` : `${key.slice(0, 4)}, several months`}
                    </h2>
                    <ul className="divide-y divide-line">
                      {list.map((p) => {
                        const projectRows = byProject.get(p.id) ?? [];
                        const a = analyse(projectRows);
                        const checked = selected.includes(p.id);
                        return (
                          <li key={p.id} className={`flex items-start gap-1 pl-2 ${checked ? 'bg-accent/10' : ''}`}>
                            <label className="mt-2 flex size-11 shrink-0 items-center justify-center md:mt-4 md:size-9">
                              <input type="checkbox" className="size-4 accent-accent" checked={checked}
                                disabled={!checked && selected.length >= MAX_COMPARE} aria-label={`Compare ${p.name}`}
                                onChange={(e) => setSelected(e.target.checked ? [...selected, p.id] : selected.filter((i) => i !== p.id))} />
                            </label>
                            <Link to={`/backtest/${p.id}`} className="grid min-w-0 flex-1 grid-cols-3 items-center gap-x-4 gap-y-3 py-4 pr-4 hover:bg-bg-2 md:grid-cols-[minmax(0,1fr)_4rem_4.5rem_4.5rem_6rem_1rem]">
                              <span className="col-span-3 min-w-0 md:col-span-1">
                                <span className="flex items-center gap-2">
                                  <span className="truncate font-semibold">{p.name}</span><StatusChip status={p.status} />
                                </span>
                                <span className="block truncate text-xs text-muted">{p.instrument}, {p.strategy}</span>
                                <span className="block truncate text-xs text-muted">{formatDate(p.start_date)} to {formatDate(p.end_date)}</span>
                              </span>
                              {[['Records', String(a.total), ''], ['Win rate', a.winRate === null ? '—' : `${a.winRate}%`, ''], ['Net R', `${a.netR}R`, tone(a.netR)]].map(([name, value, color]) => (
                                <span key={name} className="md:text-right">
                                  <span className="block text-xs text-muted">{name}</span>
                                  <span className={`block text-sm font-semibold tabular-nums ${color}`}>{value}</span>
                                </span>
                              ))}
                              <span className="hidden md:block"><Sparkline rows={projectRows} /></span>
                              <ChevronRight className="hidden size-4 text-muted md:block" aria-hidden />
                            </Link>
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
