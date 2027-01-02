import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Modal, PageHeader, Spinner, useToast } from '../../components/ui';
import { formatDate, formatDateTime, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { deleteTrade, price, signedUrls, type Attachment, type Trade } from './data';
import { ResultText } from './JournalPage';

export default function TradePage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [trade, setTrade] = useState<Trade | null>();
  const [shots, setShots] = useState<(Attachment & { url?: string })[]>([]);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [t, a] = await Promise.all([
      supabase.from('trades').select('*').eq('id', id!).eq('owner_id', profile.id).maybeSingle(),
      supabase.from('trade_attachments').select('*').eq('trade_id', id!).eq('owner_id', profile.id),
    ]);
    // 22P02: the address does not contain a valid record id.
    if (t.error?.code === '22P02') return setTrade(null);
    if (t.error || a.error) return setError('Could not load this record.');
    setTrade(t.data as Trade | null);
    // Before pictures first, each kind in the order it was added.
    const rows = (a.data as (Attachment & { created_at: string })[])
      .sort((x, y) => y.kind.localeCompare(x.kind) || x.created_at.localeCompare(y.created_at));
    try {
      const urls = await signedUrls(rows.map((r) => r.storage_path));
      setShots(rows.map((r) => ({ ...r, url: urls[r.storage_path] })));
    } catch {
      setError('Screenshots could not be loaded.');
    }
  }, [id, profile.id]);

  useEffect(() => { void load(); }, [load]);

  async function toggleArchive() {
    setBusy(true);
    const archived_at = trade!.archived_at ? null : new Date().toISOString();
    const { error } = await supabase.from('trades').update({ archived_at }).eq('id', trade!.id);
    if (error) setError(error.message);
    else {
      await load();
      toast(archived_at ? 'Record archived' : 'Record restored');
    }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    try {
      await deleteTrade(trade!.id);
      toast('Record deleted');
      navigate('/journal', { replace: true });
    } catch {
      setError('Could not delete this record.');
      setConfirming(false);
      setBusy(false);
    }
  }

  if (trade === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (trade === null) return <Empty>Record not found. <Link to="/journal" className="text-accent">Back to the journal</Link></Empty>;

  const facts: [string, string][] = [
    ['Date', formatDate(trade.trade_date)],
    ['Instrument', trade.instrument],
    ['Direction', trade.direction === 'buy' ? 'Buy' : 'Sell'],
    ['Timeframe', trade.timeframe],
    ['Entry', price(trade.entry_price)],
    ['Initial stop loss', price(trade.stop_loss)],
    ['Take profit', price(trade.take_profit)],
    ['Exit', price(trade.exit_price)],
    ['Strategy', trade.strategy || 'Not set'],
    ['Setup', trade.setup || 'Not set'],
    ['Followed rules', trade.rule_adherence === null ? 'Not recorded' : trade.rule_adherence ? 'Yes' : 'No'],
    ['Mistakes', trade.mistake_categories.join(', ') || 'None recorded'],
  ];

  return (
    <>
      <Link to="/journal" className="mb-2 inline-block py-2 text-sm text-accent tap">Back to journal</Link>
      <PageHeader title={`${trade.instrument} ${trade.direction}${trade.archived_at ? ' (archived)' : ''}`} action={
        <div className="flex flex-wrap gap-2">
          <Link to={`/today?trade=${trade.id}`} className="inline-flex h-11 items-center rounded-md bg-accent-btn px-4 text-sm font-medium text-on-accent md:h-9">Analyse</Link>
          <Link to="edit" className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm font-medium md:h-9">Edit</Link>
          <Button variant="secondary" busy={busy && !confirming} onClick={toggleArchive}>{trade.archived_at ? 'Restore' : 'Archive'}</Button>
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
          <p className="mt-4 text-xs text-muted">Created {formatDateTime(trade.created_at)}</p>
        </Card>
        {([['Before', trade.before_analysis], ['After', trade.after_analysis]] as const).map(([title, value]) => value && (
          <Card key={title} title={title}><p className="text-sm break-words whitespace-pre-wrap">{value}</p></Card>
        ))}
        <Card title="Notes">
          <p className="text-sm break-words whitespace-pre-wrap">{trade.notes || <span className="text-muted">No notes.</span>}</p>
        </Card>
        <Card title="Screenshots">
          {shots.length === 0 ? <Empty>No screenshots. Use Edit to add them.</Empty> : (
            <div className="grid gap-4 md:grid-cols-2">
              {shots.map((s) => {
                const same = shots.filter((x) => x.kind === s.kind);
                const label = same.length > 1 ? `${s.kind} ${same.indexOf(s) + 1}` : s.kind;
                return (
                  <figure key={s.id}>
                    <figcaption className="mb-1 text-xs text-muted capitalize">{label}</figcaption>
                    <a href={s.url} target="_blank" rel="noreferrer">
                      <img src={s.url} alt={`${label} screenshot`} className="w-full rounded-md border border-line" />
                    </a>
                  </figure>
                );
              })}
            </div>
          )}
        </Card>
      </div>
      {confirming && (
        <Modal title="Delete record?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">This permanently removes the record and its screenshots. Archive it instead if you may need it later.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" busy={busy} onClick={remove}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
