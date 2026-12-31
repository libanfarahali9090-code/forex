import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Modal, PageHeader, Spinner, useToast } from '../../components/ui';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { price, signedUrls } from '../journal/data';
import { ResultText } from '../journal/JournalPage';
import { KINDS } from '../journal/ScreenshotFields';
import { deleteHistoryTrade, type HistoryTrade } from './data';
import { plainLink } from './shared';

export default function HistoryTradePage() {
  const { id, tradeId } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [trade, setTrade] = useState<HistoryTrade | null>();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from('backtest_trades').select('*').eq('id', tradeId!).eq('project_id', id!).eq('owner_id', profile.id)
      .maybeSingle().then(async ({ data, error }) => {
        if (error && error.code !== '22P02') return setError('Could not load this record.');
        const found = data as HistoryTrade | null;
        setTrade(found);
        if (!found) return;
        try {
          setUrls(await signedUrls([found.before_path, found.after_path].filter((p): p is string => Boolean(p))));
        } catch {
          setError('Screenshots could not be loaded.');
        }
      });
  }, [id, tradeId, profile.id]);

  async function remove() {
    setBusy(true);
    try {
      await deleteHistoryTrade(trade!);
      toast('Historical record deleted');
      navigate(`/backtest/${id}`, { replace: true });
    } catch {
      setError('Could not delete this record.');
      setConfirming(false);
      setBusy(false);
    }
  }

  if (trade === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (trade === null) return <Empty>Record not found. <Link to="/backtest" className="text-accent">Back to the laboratory</Link></Empty>;

  const facts: [string, string][] = [
    ['Historical date', formatDate(trade.historical_date)],
    ['Instrument', trade.instrument],
    ['Session', trade.session || 'Not set'],
    ['Timeframe', trade.timeframe],
    ['Direction', trade.direction === 'buy' ? 'Buy' : 'Sell'],
    ['Setup', trade.setup || 'Not set'],
    ['Entry', price(trade.entry_price)],
    ['Initial stop loss', price(trade.stop_loss)],
    ['Take profit', price(trade.take_profit)],
    ['Exit', price(trade.exit_price)],
    ['Followed rules', trade.rule_adherence === null ? 'Not recorded' : trade.rule_adherence ? 'Yes' : 'No'],
  ];
  const shots = KINDS.map((kind) => ({ kind, url: urls[(kind === 'before' ? trade.before_path : trade.after_path) ?? ''] }))
    .filter((s) => s.url);

  return (
    <>
      <Link to={`/backtest/${id}`} className="mb-2 inline-block py-2 text-sm text-accent tap">Back to project</Link>
      <PageHeader title="Historical record" action={
        <div className="flex gap-2">
          <Link to="edit" className={plainLink}>Edit</Link>
          <Button variant="danger" onClick={() => setConfirming(true)}>Delete</Button>
        </div>
      } />
      <ErrorNote>{error}</ErrorNote>
      <div className="grid gap-4">
        <Card>
          <p className="mb-4 text-lg font-semibold"><ResultText trade={trade} /></p>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-sm break-words tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card title="Comments">
          <p className="text-sm break-words whitespace-pre-wrap">{trade.comments || <span className="text-muted">No comments.</span>}</p>
        </Card>
        <Card title="Screenshots">
          {!trade.before_path && !trade.after_path ? <Empty>No screenshots. Use Edit to add them.</Empty> : (
            <div className="grid gap-4 md:grid-cols-2">
              {shots.map((s) => (
                <figure key={s.kind}>
                  <figcaption className="mb-1 text-xs text-muted capitalize">{s.kind}</figcaption>
                  <a href={s.url} target="_blank" rel="noreferrer">
                    <img src={s.url} alt={`${s.kind} screenshot`} className="w-full rounded-md border border-line" />
                  </a>
                </figure>
              ))}
            </div>
          )}
        </Card>
      </div>
      {confirming && (
        <Modal title="Delete historical record?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">This permanently removes the record and its screenshots.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" busy={busy} onClick={remove}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
