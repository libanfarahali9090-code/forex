import { ExternalLink, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ErrorNote, PageHeader, Select } from '../components/ui';
import { supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { primaryLink } from './backtest/shared';
import ChartJournal from './chartJournal';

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

  const outline = 'inline-flex h-11 items-center gap-2 rounded-md border border-line bg-card px-4 text-sm font-medium md:h-9';
  return (
    <>
      <PageHeader title="Backtest chart" action={
        <a href={CHART_URL} target="_blank" rel="noopener noreferrer" className={outline}>
          <ExternalLink className="size-4" aria-hidden /> Open chart in new tab
        </a>
      } />
      <ErrorNote>{failed && 'Could not load your backtest projects.'}</ErrorNote>
      {projects && !failed && (
        <div className="mb-3 flex flex-wrap items-end gap-2">
          {project ? (
            <>
              <div className="w-full sm:w-72">
                <Select label="Backtest project" value={project} onChange={(e) => setChosen(e.target.value)}>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </div>
              <a href="#journal" className={`${primaryLink} gap-2`}>
                <Plus className="size-4" aria-hidden /> Record trade
              </a>
              <Link to={`/backtest/${project}`} target="_blank" className={outline}>View analysis</Link>
            </>
          ) : (
            <Link to="/backtest/new" className={primaryLink}>Create a backtest project to journal trades</Link>
          )}
        </div>
      )}
      <iframe
        src={CHART_URL} title="Global Charts View"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
        allow="fullscreen" allowFullScreen
        className="h-[75dvh] min-h-96 w-full rounded-xl border border-line bg-card shadow-card"
      />
      <p className="mt-2 text-xs text-muted">
        Chart provided by Global Charts View. If it stays blank, open it in a new tab. Trades placed on it are not saved here; record them below.
      </p>
      <div id="journal">{project && <ChartJournal key={project} projectId={project} />}</div>
    </>
  );
}
