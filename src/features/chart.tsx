import { ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorNote } from '../components/ui';
import { stopCapture } from '../lib/capture';
import { supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { primaryLink } from './backtest/shared';
import { Results, TradePanel, useJournal } from './chartJournal';

// A third-party site shown in a frame. This app cannot read anything from it.
const CHART_URL = 'https://www.globalchartsview.com/app/';

export default function ChartPage() {
  const owner = useAuth().profile!.id;
  const [projects, setProjects] = useState<{ id: string; name: string }[]>();
  const [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState('');
  const project = chosen || projects?.[0]?.id;

  useEffect(() => {
    void supabase.from('backtest_projects').select('id, name').eq('owner_id', owner).neq('status', 'archived')
      .order('created_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => { setFailed(Boolean(error)); setProjects(data ?? []); });
  }, [owner]);

  const journal = useJournal(project);
  // Screen sharing ends when the person leaves this page.
  useEffect(() => stopCapture, []);
  const outline = 'inline-flex h-11 items-center gap-2 rounded-md border border-line bg-card px-3 text-sm font-medium md:h-9';
  return (
    <>
      <h1 className="sr-only">Backtest chart</h1>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {project ? (
          <>
            <select aria-label="Backtest project" value={project} onChange={(e) => setChosen(e.target.value)}
              className="h-11 min-w-0 flex-1 basis-full rounded-md sm:basis-0 border border-line bg-card px-3 text-base sm:max-w-72 md:h-9 md:text-sm">
              {projects!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <Link to={`/backtest/${project}`} target="_blank" className={outline}>View analysis</Link>
          </>
        ) : projects && !failed && (
          <Link to="/backtest/new" className={primaryLink}>Create a backtest project to journal trades</Link>
        )}
        <a href={CHART_URL} target="_blank" rel="noopener noreferrer" className={`${outline} ml-auto`}>
          <ExternalLink className="size-4" aria-hidden /> New tab
        </a>
      </div>
      <ErrorNote>{failed && 'Could not load your backtest projects.'}</ErrorNote>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <iframe
          src={CHART_URL} title="Global Charts View"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          allow="fullscreen; clipboard-write" allowFullScreen
          className="h-[65dvh] min-h-96 w-full rounded-xl border border-line bg-card shadow-card lg:h-[calc(100dvh-5rem)] lg:min-h-[32rem] max-lg:[@media(max-height:500px)]:h-[75dvh] max-lg:[@media(max-height:500px)]:min-h-0"
        />
        {project && (
          <section aria-label="Record a trade" className="min-w-0 overflow-y-auto rounded-xl border border-line bg-card p-3 shadow-card lg:h-[calc(100dvh-5rem)] lg:min-h-[32rem]">
            <TradePanel journal={journal} />
          </section>
        )}
      </div>
      <p className="my-2 text-xs text-muted">Chart provided by Global Charts View. Trades placed on it are not saved here; use the trade panel.</p>
      <Results journal={journal} />
    </>
  );
}
