import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { plainLink } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Modal, PageHeader, Spinner, useToast } from '../../components/ui';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { signedUrls } from '../journal/data';
import { authorNames, deleteAnalysis, FIELDS, type Analysis } from './data';

export default function AnalysisView() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [analysis, setAnalysis] = useState<Analysis | null>();
  const [url, setUrl] = useState('');
  const [author, setAuthor] = useState('');
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from('market_analyses').select('*').eq('id', id!).maybeSingle().then(async ({ data, error }) => {
      if (error && error.code !== '22P02') return setError('Could not load this analysis.');
      const found = data as Analysis | null;
      setAnalysis(found);
      if (!found) return;
      try {
        if (found.owner_id !== profile.id) setAuthor((await authorNames())[found.owner_id] || 'another trader');
        if (found.screenshot_path) setUrl((await signedUrls([found.screenshot_path]))[found.screenshot_path]);
      } catch {
        setError('The screenshot could not be loaded.');
      }
    });
  }, [id, profile.id]);

  async function remove() {
    setBusy(true);
    try {
      await deleteAnalysis(analysis!);
      toast('Analysis deleted');
      navigate(`/analysis?instrument=${analysis!.instrument}`, { replace: true });
    } catch {
      setError('Could not delete this analysis.');
      setConfirming(false);
      setBusy(false);
    }
  }

  if (analysis === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (analysis === null) return <Empty>Analysis not found. <Link to="/analysis" className="text-accent">Back to analysis</Link></Empty>;
  const mine = analysis.owner_id === profile.id;

  return (
    <>
      <Link to={`/analysis?instrument=${analysis.instrument}`} className="mb-2 inline-block py-2 text-sm text-accent tap">Back to {analysis.instrument}</Link>
      <PageHeader title={`${analysis.instrument} ${analysis.period} analysis`} action={mine && (
        <div className="flex gap-2">
          <Link to="edit" className={plainLink}>Edit</Link>
          <Button variant="danger" onClick={() => setConfirming(true)}>Delete</Button>
        </div>
      )} />
      <p className="-mt-3 mb-4 text-sm text-muted">
        {formatDate(analysis.analysis_date)} · {analysis.visibility === 'shared' ? 'Shared' : 'Private'}{!mine && ` · by ${author}`}
      </p>
      <ErrorNote>{error}</ErrorNote>
      <div className="grid gap-4">
        {url && (
          <Card title="Screenshot">
            <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Chart screenshot" className="w-full rounded-md border border-line" /></a>
          </Card>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {FIELDS.filter(([f]) => analysis[f]).map(([f, label]) => (
            <Card key={f} title={label}><p className="text-sm break-words whitespace-pre-wrap">{analysis[f]}</p></Card>
          ))}
        </div>
      </div>
      {confirming && (
        <Modal title="Delete analysis?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">This permanently removes the analysis and its screenshot.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" busy={busy} onClick={remove}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
