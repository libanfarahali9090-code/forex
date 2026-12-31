import { ArrowLeft, NotebookPen, Plus, Scale, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Donut from '../../components/Donut';
import { Button, Card, Empty, ErrorNote, Modal, Spinner, StatTile, useToast } from '../../components/ui';
import { cumulativeR } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { RecordList } from '../records';
import { ChallengeCard } from './prop';
import { analyse, deleteProject, fetchRows, type HistoryTrade, type Project, type Row } from './data';
import { plainLink, primaryLink, StatusChip } from './shared';

const RChart = lazy(() => import('../RChart'));
const PAGE = 15;

export default function ProjectPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState<{ project: Project; rows: Row[] } | null>();
  const [list, setList] = useState<{ page: number; trades: HistoryTrade[] }>();
  const [page, setPage] = useState(0);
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
    void supabase.from('backtest_trades').select('*').eq('project_id', id!).eq('owner_id', profile.id)
      .order('historical_date', { ascending: false }).order('created_at', { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1)
      .then(({ data, error }) => {
        if (stale || error) return;
        setList({ page, trades: data as HistoryTrade[] });
      });
    return () => { stale = true; };
  }, [id, profile.id, page]);

  const rows = data?.rows;
  const analysis = useMemo(() => analyse(rows ?? []), [rows]);
  const points = useMemo(() => cumulativeR(rows ?? []), [rows]);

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
  const { project } = data;
  const show = (n: number | null, suffix = '') => (n === null ? '—' : `${n}${suffix}`);
  const figures: [string, string][] = [
    ['Profit factor', show(analysis.profitFactor)], ['Expectancy', show(analysis.averageR, 'R')], ['Max drawdown', `${analysis.maxDrawdown}R`],
  ];

  return (
    <>
      <Link to="/backtest" className="mb-2 inline-flex items-center gap-1 py-2 text-sm text-accent tap"><ArrowLeft className="size-4" aria-hidden />Back to laboratory</Link>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{project.name}</h1>
            <StatusChip status={project.status} />
          </div>
          <p className="text-sm text-muted">{project.instrument}, {project.strategy}. {formatDate(project.start_date)} to {formatDate(project.end_date)}.</p>
          {project.description && <p className="mt-2 max-w-prose text-sm break-words whitespace-pre-wrap">{project.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="trades/new" className={`${primaryLink} gap-2`}><Plus className="size-4" aria-hidden />Add historical record</Link>
          <Link to="edit" className={plainLink}>Edit project</Link>
          <Button variant="danger" onClick={() => setConfirming(true)}>Delete</Button>
        </div>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatTile label="Historical records" value={analysis.total} icon={NotebookPen} />
          <StatTile label="Win rate" value={show(analysis.winRate, '%')} icon={Target} tone="info" />
          <StatTile label="Average R" value={show(analysis.averageR, 'R')} icon={Scale} tone="warn" />
          <StatTile label="Net R" value={`${analysis.netR}R`} icon={analysis.netR < 0 ? TrendingDown : TrendingUp} tone={analysis.netR < 0 ? 'danger' : 'success'} />
        </div>
        <ChallengeCard owner={profile.id} projectId={project.id} firmId={project.prop_firm_id ?? null} rows={data.rows}
          onChange={(prop_firm_id) => setData({ ...data, project: { ...project, prop_firm_id } })} />
        <div className="grid gap-4 xl:grid-cols-3">
          <Card title="Outcomes">
            <Donut caption="records" slices={[
              { label: 'Wins', value: analysis.wins, color: 'var(--success)' },
              { label: 'Losses', value: analysis.losses, color: 'var(--danger)' },
              { label: 'Break-even', value: analysis.breakeven, color: 'var(--warn)' },
            ]} />
            <dl className="mt-4 divide-y divide-line border-t border-line text-sm">
              {figures.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-2"><dt className="text-muted">{label}</dt><dd className="font-medium tabular-nums">{value}</dd></div>
              ))}
            </dl>
          </Card>
          <Card title="Cumulative R" className="xl:col-span-2">
            {points.length ? <Suspense fallback={<Spinner />}><RChart points={points} theme={profile.theme} /></Suspense>
              : <Empty>Add records to see the curve.</Empty>}
          </Card>
        </div>
        <section aria-label="Historical records">
          <h2 className="mb-2 text-sm font-semibold">Historical records</h2>
          {!list ? <Spinner /> : analysis.total === 0 ? <Card><Empty>No historical records yet.</Empty></Card> : (
            <RecordList rows={list.trades.map((t) => ({
              id: t.id, to: `trades/${t.id}`, date: t.historical_date, instrument: t.instrument, direction: t.direction,
              timeframe: t.timeframe, details: [t.session, t.setup], result: t.result, r: t.r_multiple,
            }))} />
          )}
          {analysis.total > PAGE && (
            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
              <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-muted">Page {page + 1} of {Math.ceil(analysis.total / PAGE)}</span>
              <Button variant="secondary" disabled={(page + 1) * PAGE >= analysis.total} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          )}
        </section>
      </div>
      {confirming && (
        <Modal title="Delete project?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">
            This permanently removes the project, its {analysis.total} historical records and their screenshots.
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
