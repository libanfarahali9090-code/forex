import { ArrowLeft, ChartLine, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ResultsCard, TradeCards } from '../../components/tradeViews';
import { Button, Card, Empty, ErrorNote, Modal, Spinner, useToast } from '../../components/ui';
import { computeStats } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import AccountReport from './AccountReport';
import { accountOf, ACCOUNTS, deleteProject, fetchRows, HISTORY_RESULTS, type HistoryTrade, type Project, type Row } from './data';
import ProjectReport from './ProjectReport';
import { primaryLink, StatusChip } from './shared';

const PAGE = 15;
const icon = 'flex size-11 shrink-0 items-center justify-center rounded-md border border-line text-muted hover:text-text md:size-9';
const FILTERS = { result: Object.entries(HISTORY_RESULTS) as [string, string][], direction: [['buy', 'Buy'], ['sell', 'Sell']] as [string, string][] };

export default function ProjectPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<{ project: Project; rows: Row[] } | null>();
  const [list, setList] = useState<{ trades: HistoryTrade[]; total: number }>();
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<{ result: string[]; direction: string[] }>({ result: [], direction: [] });
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'report' ? 'report' : 'journal';
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const project = await supabase.from('backtest_projects').select('*').eq('id', id!).eq('owner_id', profile.id).maybeSingle();
    if (project.error?.code === '22P02' || (!project.error && !project.data)) return setData(null);
    if (project.error) return setError('Could not load this project.');
    try {
      setData({ project: project.data as Project, rows: await fetchRows(profile.id, id) });
    } catch {
      setError('Could not load the records.');
    }
  }, [id, profile.id]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let stale = false;
    let query = supabase.from('backtest_trades').select('*', { count: 'exact' }).eq('project_id', id!).eq('owner_id', profile.id);
    if (picked.result.length) query = query.in('result', picked.result);
    if (picked.direction.length) query = query.in('direction', picked.direction);
    void query.order('historical_date', { ascending: false }).order('created_at', { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1)
      .then(({ data, error, count }) => {
        if (stale || error) return;
        setList({ trades: data as HistoryTrade[], total: count ?? data.length });
      });
    return () => { stale = true; };
  }, [id, profile.id, page, picked]);

  function toggle(key: 'result' | 'direction', value: string) {
    const values = picked[key];
    setPicked({ ...picked, [key]: values.includes(value) ? values.filter((v) => v !== value) : [...values, value] });
    setPage(0);
  }

  async function remove() {
    setBusy(true);
    try {
      await deleteProject(id!);
      toast('Project deleted');
      navigate('/backtest', { replace: true });
    } catch {
      setError('Could not delete this project.');
      setConfirming(false);
      setBusy(false);
    }
  }

  if (data === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (data === null) return <Empty>Project not found. <Link to="/backtest" className="text-accent">Back to the laboratory</Link></Empty>;
  const { project, rows } = data;
  const stats = computeStats(rows);
  const filtered = picked.result.length + picked.direction.length > 0;

  return (
    <>
      <Link to={accountOf(project) === 'prop' ? '/backtest?account=prop' : '/backtest'} className="mb-2 inline-flex items-center gap-1 py-2 text-sm text-accent tap"><ArrowLeft className="size-4" aria-hidden />Back to laboratory</Link>
      <div className="mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{project.name}</h1>
          <StatusChip status={project.status} />
          <span className="rounded-full border border-line px-2.5 py-0.5 text-xs font-medium">{ACCOUNTS[accountOf(project)]}</span>
        </div>
        <p className="text-sm text-muted">{project.instrument}, {project.strategy}. {formatDate(project.start_date)} to {formatDate(project.end_date)}.</p>
        {project.description && <p className="mt-2 max-w-prose text-sm break-words whitespace-pre-wrap">{project.description}</p>}
      </div>
      <div className="mb-3 flex gap-2">
        <Link to={`/chart?project=${project.id}`} className={`${primaryLink} flex-1 gap-1.5 sm:flex-none`}><ChartLine className="size-4" aria-hidden />Chart</Link>
        <Link to="trades/new" className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-md border border-accent px-2 text-sm font-medium whitespace-nowrap text-accent sm:flex-none sm:px-4 md:h-9"><Plus className="size-4" aria-hidden />Add record</Link>
        <Link to="edit" className={`${icon} sm:ml-auto`} aria-label="Edit project" title="Edit project"><Pencil className="size-4" aria-hidden /></Link>
        <button type="button" onClick={() => setConfirming(true)} className={`${icon} hover:!text-danger`} aria-label="Delete project" title="Delete project"><Trash2 className="size-4" aria-hidden /></button>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1 sm:w-80" role="group" aria-label="Project view">
          {([['journal', 'Journal'], ['report', 'Report']] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={tab === value}
              onClick={() => setParams(value === 'report' ? { tab: value } : {}, { replace: true })}
              className={`h-10 rounded-lg text-sm font-medium md:h-8 ${tab === value ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
              {label}
            </button>
          ))}
        </div>

        <ResultsCard stats={stats} rows={rows} noun="record" />

        {tab === 'report' ? (
          <>
            <AccountReport project={project} rows={rows}
              onFirm={(prop_firm_id) => setData({ ...data, project: { ...project, prop_firm_id } })} />
            {rows.length ? <ProjectReport rows={rows} start={project.start_date} /> : <Card><Empty>Add records to build the report.</Empty></Card>}
          </>
        ) : (
          <section aria-label="Historical records" className="grid gap-3">
            {stats.total > 0 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter records">
                {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).flatMap((key) => FILTERS[key].map(([value, label]) => {
                  const on = picked[key].includes(value);
                  return (
                    <button key={value} type="button" aria-pressed={on} onClick={() => toggle(key, value)}
                      className={`flex h-10 items-center gap-1 rounded-lg border px-3 text-sm font-medium md:h-9 ${on ? 'border-accent bg-accent/12 text-accent' : 'border-line bg-card text-muted hover:text-text'}`}>
                      {on && <Check className="size-3.5" aria-hidden />}{label}
                    </button>
                  );
                }))}
                {filtered && <button type="button" onClick={() => { setPicked({ result: [], direction: [] }); setPage(0); }} className="h-10 px-2 text-sm font-medium text-accent md:h-9">Clear</button>}
              </div>
            )}
            {!list ? <Spinner /> : list.trades.length === 0 ? <Card><Empty>{filtered ? 'No records match these filters.' : 'No historical records yet.'}</Empty></Card> : (
              <TradeCards rows={list.trades.map((t) => ({
                id: t.id, to: `trades/${t.id}`, date: t.historical_date, instrument: t.instrument, direction: t.direction,
                timeframe: t.timeframe, details: [t.session, t.setup], result: t.result, r: t.r_multiple,
              }))} />
            )}
            {list && list.total > PAGE && (
              <div className="flex items-center justify-between gap-3 text-sm">
                <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
                <span className="text-muted">Page {page + 1} of {Math.ceil(list.total / PAGE)}</span>
                <Button variant="secondary" disabled={(page + 1) * PAGE >= list.total} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            )}
          </section>
        )}
      </div>
      {confirming && (
        <Modal title="Delete project?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">
            This permanently removes the project, its {rows.length} historical records and their screenshots.
            To keep them, set the status to Archived instead.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" busy={busy} onClick={remove}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
