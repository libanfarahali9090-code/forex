import { ArrowLeft, ExternalLink, Maximize, Minimize, NotebookPen, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ErrorNote } from '../components/ui';
import { stopCapture } from '../lib/capture';
import { stopReader, warmReader } from '../lib/readChart';
import { supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { ChallengePanel, ChallengeStrip, useChallenge } from './backtest/ChartChallenge';
import { primaryLink } from './backtest/shared';
import { Results, TradePanel, useJournal } from './chartJournal';

// A third-party site shown in a frame. This app cannot read anything from it.
const CHART_URL = 'https://www.globalchartsview.com/app/';

export default function ChartPage() {
  const owner = useAuth().profile!.id;
  const [projects, setProjects] = useState<{ id: string; name: string }[]>();
  const [failed, setFailed] = useState(false);
  // A project page can open the chart on itself.
  const asked = useSearchParams()[0].get('project');
  const [chosen, setChosen] = useState('');
  const project = chosen || (projects?.find((p) => p.id === asked) ?? projects?.[0])?.id;

  useEffect(() => {
    void supabase.from('backtest_projects').select('id, name').eq('owner_id', owner).neq('status', 'archived')
      .order('created_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => { setFailed(Boolean(error)); setProjects(data ?? []); });
  }, [owner]);

  const journal = useJournal(project);
  const challenge = useChallenge(journal);
  // The trade panel stays mounted while closed, so typed prices and images are kept.
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  // Screen sharing and full screen end when the person leaves this page.
  useEffect(() => {
    // The "Download the app" card would cover the trade panel.
    document.body.dataset.fullChart = '';
    const sync = () => setFull(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      delete document.body.dataset.fullChart;
      stopCapture();
      stopReader();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  // Get the price reader ready while the trader is still taking the picture.
  useEffect(() => {
    if (open) void warmReader().catch(() => {});
  }, [open]);

  function toggleFull() {
    void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  }

  const icon = 'flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-card hover:border-accent';
  const outline = 'inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-line px-3 text-sm font-medium';
  return (
    <div className="flex h-dvh flex-col pb-[env(safe-area-inset-bottom)]">
      <h1 className="sr-only">Backtest chart</h1>
      <div className="flex h-13 shrink-0 items-center gap-2 border-b border-line bg-bg-2 px-2">
        <Link to="/" aria-label="Back to dashboard" title="Back to dashboard" className={icon}>
          <ArrowLeft className="size-4.5" aria-hidden />
        </Link>
        {project && (
          <select aria-label="Backtest project" value={project} onChange={(e) => setChosen(e.target.value)}
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-base sm:max-w-72 md:text-sm">
            {projects!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <span className="ml-auto" />
        {document.fullscreenEnabled && (
          <button type="button" onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen' : 'Full screen'} className={icon}>
            {full ? <Minimize className="size-4.5" aria-hidden /> : <Maximize className="size-4.5" aria-hidden />}
          </button>
        )}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="trade-panel"
          aria-label="Trade panel" title="Trade panel"
          className="flex h-10 shrink-0 items-center gap-2 rounded-lg bg-accent-btn px-3 text-sm font-medium text-on-accent">
          <NotebookPen className="size-4.5" aria-hidden /> Trade
        </button>
      </div>
      <ErrorNote>{failed && 'Could not load your backtest projects.'}</ErrorNote>
      <ChallengeStrip challenge={challenge} onOpen={() => setOpen(true)} />
      <div className="relative min-h-0 flex-1">
        <iframe
          src={CHART_URL} title="Global Charts View"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
          allow="fullscreen; clipboard-write" allowFullScreen
          className="absolute inset-0 size-full bg-card"
        />
        {/* Not a modal: the chart stays usable beside it. */}
        <section id="trade-panel" aria-label="Record a trade" data-hide-on-capture hidden={!open}
          onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
          className="absolute inset-x-0 bottom-0 flex max-h-[80%] flex-col rounded-t-2xl border border-line bg-card shadow-xl [&[hidden]]:hidden sm:inset-x-auto sm:top-2 sm:right-2 sm:bottom-2 sm:max-h-none sm:w-80 sm:rounded-2xl">
          <div className="flex shrink-0 items-center justify-between border-b border-line py-1 pr-1 pl-3">
            <h2 className="text-sm font-semibold">Record a trade</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close trade panel" className="flex size-10 items-center justify-center rounded-lg text-muted hover:text-text">
              <X className="size-4.5" aria-hidden />
            </button>
          </div>
          <div className="relative grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3">
            {project && <ChallengePanel challenge={challenge} />}
            {project ? <TradePanel journal={journal} /> : projects && !failed && (
              <Link to="/backtest/new" className={primaryLink}>Create a backtest project to journal trades</Link>
            )}
            <Results journal={journal} />
            <div className="flex gap-2">
              {project && <Link to={`/backtest/${project}`} target="_blank" className={outline}>View analysis</Link>}
              <a href={CHART_URL} target="_blank" rel="noopener noreferrer" className={outline}>
                <ExternalLink className="size-4" aria-hidden /> New tab
              </a>
            </div>
            <p className="text-xs text-muted">Chart provided by Global Charts View. Trades placed on it are not saved here; use this panel.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
