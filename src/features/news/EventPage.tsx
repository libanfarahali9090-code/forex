import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Facts, plainLink, TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Modal, PageHeader, Spinner, useToast } from '../../components/ui';
import { formatDate, formatDateTime, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { evidence, type NewsEvent } from './data';

type Note = { id: string; body: string; created_at: string };

function Notes({ eventId }: { eventId: string }) {
  const profile = useAuth().profile!;
  const toast = useToast();
  const [notes, setNotes] = useState<Note[]>();
  const [body, setBody] = useState('');
  const [editing, setEditing] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('news_notes').select('id, body, created_at')
      .eq('news_event_id', eventId).eq('owner_id', profile.id).order('created_at');
    if (error) setError('Could not load your notes.');
    setNotes(data ?? []);
  }, [eventId, profile.id]);

  useEffect(() => { void load(); }, [load]);

  async function run(action: () => PromiseLike<{ error: { message: string } | null }>, message: string) {
    setBusy(true);
    setError('');
    const { error } = await action();
    if (error) setError(error.message);
    else {
      setBody('');
      setEditing(undefined);
      await load();
      toast(message);
    }
    setBusy(false);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return setError('Write something first.');
    void run(() => editing
      ? supabase.from('news_notes').update({ body: body.trim() }).eq('id', editing)
      : supabase.from('news_notes').insert({ news_event_id: eventId, body: body.trim() }), 'Note saved');
  }

  return (
    <Card title="My research notes (private)">
      {!notes ? <Spinner /> : (
        <ul className="mb-4 divide-y divide-line">
          {notes.map((n) => (
            <li key={n.id} className="py-3 text-sm">
              <p className="break-words whitespace-pre-wrap">{n.body}</p>
              <p className="mt-1 text-xs text-muted">{formatDateTime(n.created_at)}</p>
              <div className="mt-2 flex gap-2">
                <Button variant="secondary" onClick={() => { setEditing(n.id); setBody(n.body); }}>Edit note</Button>
                <Button variant="danger" disabled={busy} onClick={() => {
                  if (window.confirm('Delete this note?')) void run(() => supabase.from('news_notes').delete().eq('id', n.id), 'Note deleted');
                }}>Delete note</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="grid gap-3">
        <TextArea label={editing ? 'Edit note' : 'New note'} value={body} onChange={(e) => setBody(e.target.value)} />
        <ErrorNote>{error}</ErrorNote>
        <div className="flex gap-2">
          <Button type="submit" busy={busy}>{editing ? 'Update note' : 'Add note'}</Button>
          {editing && <Button variant="secondary" onClick={() => { setEditing(undefined); setBody(''); }}>Cancel</Button>}
        </div>
      </form>
    </Card>
  );
}

export default function EventPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [event, setEvent] = useState<NewsEvent | null>();
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    void supabase.from('news_events').select('*, categories(name)').eq('id', id!).maybeSingle().then(({ data, error }) => {
      if (error && error.code !== '22P02') return setError('Could not load this event.');
      setEvent(data as NewsEvent | null);
    });
  }, [id]);

  async function remove() {
    const { error } = await supabase.from('news_events').delete().eq('id', id!);
    setConfirming(false);
    if (error) return setError(error.message);
    toast('Event deleted');
    navigate('/news', { replace: true });
  }

  if (event === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (event === null) return <Empty>Event not found. <Link to="/news" className="text-accent">Back to news</Link></Empty>;

  const trust = evidence(event);
  const editable = event.is_shared ? profile.role === 'admin' : event.owner_id === profile.id;

  return (
    <>
      <Link to="/news" className="mb-2 inline-block py-2 text-sm text-accent tap">Back to news</Link>
      <PageHeader title={event.title} action={editable && (
        <div className="flex gap-2">
          <Link to="edit" className={plainLink}>Edit</Link>
          <Button variant="danger" onClick={() => setConfirming(true)}>Delete</Button>
        </div>
      )} />
      <ErrorNote>{error}</ErrorNote>
      <div className="grid gap-4">
        <Card className={event.importance === 'high' ? 'border-danger' : ''}>
          {event.importance === 'high' && <p className="mb-3 text-sm font-semibold text-danger uppercase">High impact</p>}
          <Facts items={[
            ['Date', formatDate(event.published_on)],
            ['Currency', event.currency],
            ['Importance', <span className="capitalize">{event.importance}</span>],
            ['Category', event.categories?.name ?? 'None'],
            ['Previous', event.previous || '—'],
            ['Forecast (expectation)', event.forecast || '—'],
            ['Actual (published)', event.actual || '—'],
            ['Source', event.source_url
              ? <a href={event.source_url} target="_blank" rel="noreferrer noopener" className="tap text-accent underline">{event.source || 'Open source'}</a>
              : event.source || 'Not given'],
          ]} />
          <p className={`mt-4 text-sm ${trust.tone}`}>{trust.label}. <span className="text-muted">{trust.help}</span></p>
          {event.is_shared && <p className="mt-1 text-xs text-muted">Published to all traders by an administrator.</p>}
        </Card>
        <Notes eventId={event.id} />
      </div>
      {confirming && (
        <Modal title="Delete event?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">
            This permanently removes the event and the notes attached to it{event.is_shared ? ', including other traders\' notes' : ''}.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" onClick={remove}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
