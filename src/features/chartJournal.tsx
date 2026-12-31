import { Image } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Empty, ErrorNote, Spinner } from '../components/ui';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { analyse, fetchRows, type Analysis, type HistoryTrade, type Project } from './backtest/data';
import { Editor, type Carry } from './backtest/HistoryTradeForm';

type Data = { project: Project; analysis: Analysis; recent: HistoryTrade[] };

/** Entry form, results and latest records for one project, shown under the chart. */
export default function ChartJournal({ projectId }: { projectId: string }) {
  const owner = useAuth().profile!.id;
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState(0);
  const [carry, setCarry] = useState<Carry>();

  const load = useCallback(async () => {
    const [project, rows, recent] = await Promise.all([
      supabase.from('backtest_projects').select('*').eq('id', projectId).eq('owner_id', owner).single(),
      fetchRows(owner, projectId),
      supabase.from('backtest_trades').select('*').eq('project_id', projectId).eq('owner_id', owner)
        .order('created_at', { ascending: false }).limit(5),
    ]);
    if (project.error || recent.error) throw project.error ?? recent.error;
    return { project: project.data as Project, analysis: analyse(rows), recent: recent.data as HistoryTrade[] };
  }, [projectId, owner]);

  useEffect(() => {
    load().then(setData, () => setFailed(true));
  }, [load, count]);

  if (failed) return <ErrorNote>Could not load this project.</ErrorNote>;
  if (!data) return <Spinner />;
  const { project, analysis, recent } = data;
  const figures: [string, string | number][] = [
    ['Records', analysis.total],
    ['Win rate', analysis.winRate === null ? '—' : `${analysis.winRate}%`],
    ['Average R', analysis.averageR === null ? '—' : `${analysis.averageR}R`],
    ['Net R', `${analysis.netR}R`],
    ['Profit factor', analysis.profitFactor ?? '—'],
    ['Max drawdown', `${analysis.maxDrawdown}R`],
  ];

  return (
    <div className="mt-6 grid gap-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {figures.map(([label, value]) => (
          <Card key={label}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
          </Card>
        ))}
      </dl>
      <h2 className="text-base font-semibold">New backtest record</h2>
      <Editor key={count} project={project} trade={null} carry={carry}
        onSaved={(saved) => { setCarry(saved); setCount((n) => n + 1); }} />
      <Card title="Latest records">
        {recent.length === 0 ? <Empty>No records yet.</Empty> : (
          <ul className="divide-y divide-line">
            {recent.map((t) => (
              <li key={t.id}>
                <Link to={`/backtest/${project.id}/trades/${t.id}`} target="_blank" className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span>
                    <span className={`font-medium uppercase ${t.direction === 'buy' ? 'text-success' : 'text-danger'}`}>{t.direction}</span>
                    <span className="text-muted"> · {formatDate(t.historical_date)} · {t.timeframe}</span>
                  </span>
                  <span className="flex items-center gap-2 tabular-nums">
                    {(t.before_path || t.after_path) && <Image className="size-4 text-muted" aria-label="Has screenshots" />}
                    {t.r_multiple === null ? '—' : `${t.r_multiple}R`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
