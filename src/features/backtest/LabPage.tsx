import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, PageHeader, Select, Spinner } from '../../components/ui';
import { groupRows, periodKey, type Grouping } from '../../lib/stats';
import { formatDate } from '../../lib/supabase';
import { useAuth } from '../auth';
import { INSTRUMENTS } from '../journal/data';
import { analyse, fetchProjects, fetchRows, MONTHS, STATUSES, type Project, type Row } from './data';
import { CompareTable, primaryLink, Tiles } from './shared';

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
      <Tiles analysis={analyse(rows)} />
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

  const header = <PageHeader title="Backtesting Laboratory" action={<Link to="/backtest/new" className={primaryLink}>New project</Link>} />;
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
  const tab = (active: boolean) =>
    `inline-flex h-11 items-center border-b-2 px-3 text-sm font-medium md:h-9 ${active ? 'border-accent text-text' : 'border-transparent text-muted'}`;

  return (
    <>
      {header}
      <p className="-mt-3 mb-3 text-xs text-muted">Historical simulation. These figures are never mixed with your trading journal.</p>
      <div className="mb-3 flex gap-1 border-b border-line">
        <button type="button" className={tab(view === 'projects')} onClick={() => set('view', '')}>Projects</button>
        <button type="button" className={tab(view === 'reports')} onClick={() => set('view', 'reports')}>Reports</button>
      </div>
      <Card className="mb-4">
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
                  <Card key={key} title={`${key.slice(0, 4)} · ${month ? MONTHS[month - 1] : 'Multi-month'}`}>
                    <ul className="divide-y divide-line">
                      {list.map((p) => {
                        const a = analyse(byProject.get(p.id) ?? []);
                        const checked = selected.includes(p.id);
                        return (
                          <li key={p.id} className="flex items-start gap-2 py-2">
                            <label className="flex size-11 shrink-0 items-center justify-center md:size-9">
                              <input type="checkbox" className="size-4" checked={checked}
                                disabled={!checked && selected.length >= MAX_COMPARE} aria-label={`Compare ${p.name}`}
                                onChange={(e) => setSelected(e.target.checked ? [...selected, p.id] : selected.filter((i) => i !== p.id))} />
                            </label>
                            <Link to={`/backtest/${p.id}`} className="grid min-w-0 flex-1 gap-x-4 py-1 text-sm hover:bg-bg-2 md:grid-cols-[1fr_auto]">
                              <span className="truncate font-medium">{p.instrument} · {p.name}</span>
                              <span className="text-muted md:text-right">{STATUSES[p.status]}</span>
                              <span className="truncate text-muted">{p.strategy} · {formatDate(p.start_date)} to {formatDate(p.end_date)}</span>
                              <span className="text-muted tabular-nums md:text-right">
                                {a.total} records · {a.winRate === null ? 'no win rate' : `${a.winRate}% wins`} · {a.netR}R
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </Card>
                );
              })}
            </>
          )}
        </div>
      )}
    </>
  );
}
