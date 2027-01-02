import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { plainLink, primaryLink, TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, Modal, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { signedLinks } from '../../lib/files';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { deleteBook, NOTE_KINDS, STATUSES, type Book, type Note, type NoteKind, type Status } from './data';

function ReadingCard({ book }: { book: Book }) {
  const toast = useToast();
  const current = book.reading_progress?.[0];
  const [status, setStatus] = useState<Status>(current?.status ?? 'to_read');
  const [progress, setProgress] = useState(String(current?.progress ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(e: FormEvent) {
    e.preventDefault();
    const value = status === 'finished' ? 100 : Number(progress);
    if (!Number.isInteger(value) || value < 0 || value > 100) return setError('Progress must be a whole number from 0 to 100.');
    setBusy(true);
    setError('');
    const { error } = await supabase.from('reading_progress')
      .upsert({ book_id: book.id, status, progress: value }, { onConflict: 'owner_id,book_id' });
    setBusy(false);
    if (error) return setError('Could not save your progress.');
    setProgress(String(value));
    toast('Progress saved');
  }

  return (
    <Card title="My reading">
      <form onSubmit={save} className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as Status)}>
          {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Input label="Progress (%)" type="number" min={0} max={100} value={status === 'finished' ? '100' : progress}
          disabled={status === 'finished'} onChange={(e) => setProgress(e.target.value)} />
        <Button type="submit" busy={busy} className="col-span-2 sm:col-span-1">Save progress</Button>
      </form>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full bg-accent" style={{ width: `${status === 'finished' ? 100 : Math.min(100, Math.max(0, Number(progress) || 0))}%` }} />
      </div>
      <ErrorNote>{error}</ErrorNote>
    </Card>
  );
}

function NotesCard({ bookId }: { bookId: string }) {
  const toast = useToast();
  const [notes, setNotes] = useState<Note[]>();
  const [editing, setEditing] = useState<Note | null>(null);
  const [kind, setKind] = useState<NoteKind>('note');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Changing the key empties the form after a save.
  const [round, setRound] = useState(0);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('book_notes').select('*').eq('book_id', bookId)
      .order('page', { nullsFirst: false }).order('created_at');
    if (error) return setError('Could not load your notes.');
    setNotes(data as Note[]);
  }, [bookId]);
  useEffect(() => { void load(); }, [load]);

  function reset() {
    setEditing(null);
    setKind('note');
    setRound((n) => n + 1);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = String(form.get('body') ?? '').trim();
    const chapter = String(form.get('chapter') ?? '').trim() || null;
    const page = Number(form.get('page')) || null;
    if (kind === 'bookmark' ? !page && !chapter : !body) {
      return setError(kind === 'bookmark' ? 'A bookmark needs a page or a chapter.' : 'Write something first.');
    }
    if (page !== null && (!Number.isInteger(page) || page < 1)) return setError('The page must be a whole number above zero.');
    const row = { kind, body, chapter, page };
    setBusy(true);
    setError('');
    const saved = editing
      ? await supabase.from('book_notes').update(row).eq('id', editing.id)
      : await supabase.from('book_notes').insert({ ...row, book_id: bookId });
    setBusy(false);
    if (saved.error) return setError('Could not save this note.');
    toast('Note saved');
    reset();
    await load();
  }

  async function remove(note: Note) {
    if (!window.confirm('Delete this note?')) return;
    const { error } = await supabase.from('book_notes').delete().eq('id', note.id);
    if (error) return setError('Could not delete this note.');
    if (editing?.id === note.id) reset();
    await load();
  }

  return (
    <Card title="My notes, highlights and bookmarks">
      <p className="-mt-3 mb-3 text-xs text-muted">Only you can see these.</p>
      <form key={`${editing?.id ?? 'new'}-${round}`} onSubmit={submit} className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value as NoteKind)}>
              {Object.entries(NOTE_KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </div>
          <Input label="Chapter" name="chapter" defaultValue={editing?.chapter ?? ''} maxLength={120} />
          <Input label="Page" name="page" type="number" min={1} defaultValue={editing?.page ?? ''} />
        </div>
        <TextArea label="Text" name="body" defaultValue={editing?.body ?? ''} />
        <ErrorNote>{error}</ErrorNote>
        <div className="flex gap-2">
          <Button type="submit" busy={busy}>{editing ? 'Update note' : 'Add note'}</Button>
          {editing && <Button variant="secondary" onClick={reset}>Cancel edit</Button>}
        </div>
      </form>
      {!notes ? <Spinner /> : notes.length === 0 ? <Empty>No notes for this book yet.</Empty> : (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {notes.map((n) => (
            <li key={n.id} className="grid gap-1 py-3 text-sm">
              <span className="text-xs text-muted">{NOTE_KINDS[n.kind]}{n.chapter && ` · ${n.chapter}`}{n.page && ` · page ${n.page}`}</span>
              {n.body && <p className={`break-words whitespace-pre-wrap ${n.kind === 'highlight' ? 'border-l-4 border-accent pl-3' : ''}`}>{n.body}</p>}
              <span className="flex gap-4">
                <button type="button" className="py-1 text-accent" onClick={() => { setEditing(n); setKind(n.kind); setError(''); }}>Edit</button>
                <button type="button" className="py-1 text-danger" onClick={() => remove(n)}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function BookPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [book, setBook] = useState<Book | null>();
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from('books').select('*, categories(name), reading_progress(book_id, status, progress)').eq('id', id!).maybeSingle()
      .then(async ({ data, error }) => {
        if (error && error.code !== '22P02') return setError('Could not load this book.');
        const found = data as Book | null;
        setBook(found);
        if (!found) return;
        try {
          setLinks(await signedLinks('library', [found.file_path, found.cover_path].flatMap((p) => p ?? [])));
        } catch {
          setError('The files could not be loaded.');
        }
      });
  }, [id]);

  async function remove() {
    setBusy(true);
    try {
      await deleteBook(book!);
      toast('Book deleted');
      navigate('/library?view=books', { replace: true });
    } catch {
      setError('Could not delete this book.');
      setConfirming(false);
      setBusy(false);
    }
  }

  if (book === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (book === null) return <Empty>Book not found. <Link to="/library?view=books" className="text-accent">Back to the library</Link></Empty>;
  const editable = book.is_shared ? profile.role === 'admin' : book.owner_id === profile.id;

  return (
    <>
      <Link to="/library?view=books" className="mb-2 inline-block py-2 text-sm text-accent tap">Back to the library</Link>
      <PageHeader title={book.title} action={editable && (
        <div className="flex gap-2">
          <Link to="edit" className={plainLink}>Edit</Link>
          <Button variant="danger" onClick={() => setConfirming(true)}>Delete</Button>
        </div>
      )} />
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <Card>
          <div className="flex flex-col gap-4 sm:flex-row">
            {book.cover_path && links[book.cover_path] && (
              <img src={links[book.cover_path]} alt={`Cover of ${book.title}`} className="w-40 self-start rounded-md border border-line" />
            )}
            <div className="min-w-0 text-sm break-words">
              {book.author && <p className="font-medium">{book.author}</p>}
              <p className="text-muted">{book.categories?.name ?? 'No category'} · {book.is_shared ? 'Shared book' : 'My upload'}</p>
              {book.description && <p className="mt-2 max-w-prose whitespace-pre-wrap">{book.description}</p>}
              {book.file_path
                ? links[book.file_path] && <a href={links[book.file_path]} target="_blank" rel="noreferrer" className={`${primaryLink} mt-3`}>Open PDF</a>
                : <p className="mt-3 text-muted">No PDF attached.</p>}
            </div>
          </div>
        </Card>
        <ReadingCard key={book.id} book={book} />
        <NotesCard bookId={book.id} />
      </div>
      {confirming && (
        <Modal title="Delete book?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">
            This permanently removes the book, its files and {book.is_shared ? "every trader's" : 'your'} notes and progress for it.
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
