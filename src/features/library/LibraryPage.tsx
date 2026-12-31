import { BookOpen } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Pager, primaryLink, useQuery } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { signedLinks } from '../../lib/files';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Tabs } from '../records';
import { NOTE_KINDS, STATUSES, type Book, type Note, type Resource } from './data';

const PAGE = 12;
const matches = (term: string, ...values: (string | null | undefined)[]) =>
  !term || values.some((v) => v?.toLowerCase().includes(term.toLowerCase()));

function Books() {
  const profile = useAuth().profile!;
  const { get, set } = useQuery();
  const [data, setData] = useState<{ books: Book[]; covers: Record<string, string>; categories: { id: string; name: string }[] }>();
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    async function load() {
      const [books, categories] = await Promise.all([
        supabase.from('books').select('*, categories(name), reading_progress(book_id, status, progress)').order('title').limit(1000),
        supabase.from('categories').select('id, name').eq('kind', 'library').order('name'),
      ]);
      if (books.error || categories.error) throw books.error ?? categories.error;
      const list = books.data as Book[];
      // A missing cover must not hide the shelf.
      const covers = await signedLinks('library', list.flatMap((b) => b.cover_path ?? [])).catch(() => ({}));
      if (!stale) setData({ books: list, covers, categories: categories.data });
    }
    load().catch(() => { if (!stale) setError('Could not load the library.'); });
    return () => { stale = true; };
  }, []);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <Spinner />;

  const found = data.books.filter((b) =>
    matches(get('q'), b.title, b.author) &&
    (!get('category') || b.category_id === get('category')) &&
    (!get('shelf') || (get('shelf') === 'shared' ? b.is_shared : !b.is_shared && b.owner_id === profile.id)) &&
    (!get('status') || (b.reading_progress?.[0]?.status ?? 'to_read') === get('status')));
  const page = Math.min(Math.max(0, Number(get('page')) || 0), Math.max(0, Math.ceil(found.length / PAGE) - 1));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Card>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="col-span-2">
            <Input label="Search" type="search" placeholder="Title or author" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
          </div>
          <Select label="Category" value={get('category')} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All</option>{data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select label="Shelf" value={get('shelf')} onChange={(e) => set({ shelf: e.target.value })}>
            <option value="">Everything</option><option value="shared">Shared books</option><option value="mine">My uploads</option>
          </Select>
          <Select label="Reading status" value={get('status')} onChange={(e) => set({ status: e.target.value })}>
            <option value="">All</option>{Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
      </Card>
      {found.length === 0 ? (
        <Card><Empty>{data.books.length ? 'No books match these filters.' : 'No books yet. Add your first one.'}</Empty></Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {found.slice(page * PAGE, page * PAGE + PAGE).map((b) => {
            const reading = b.reading_progress?.[0];
            return (
              <li key={b.id} className="min-w-0">
                <Link to={`/library/${b.id}`} className="flex h-full flex-col overflow-hidden rounded-lg border border-line bg-card hover:border-accent">
                  {b.cover_path && data.covers[b.cover_path] ? (
                    <img src={data.covers[b.cover_path]} alt="" loading="lazy" className="aspect-3/4 w-full bg-bg-2 object-cover" />
                  ) : (
                    <span className="flex aspect-3/4 w-full items-center justify-center bg-bg-2 text-muted"><BookOpen className="size-8" aria-hidden /></span>
                  )}
                  <span className="grid gap-0.5 p-3 text-xs text-muted">
                    <span className="text-sm font-semibold break-words text-text">{b.title}</span>
                    {b.author && <span className="truncate">{b.author}</span>}
                    <span className="truncate">{b.categories?.name ?? 'No category'}{b.is_shared && ' · Shared'}</span>
                    <span>{STATUSES[reading?.status ?? 'to_read']}{reading?.status === 'reading' && `, ${reading.progress}%`}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pager page={page} size={PAGE} total={found.length} onPage={(p) => set({ page: String(p) })} />
    </div>
  );
}

function Notes() {
  const { get, set } = useQuery();
  const [notes, setNotes] = useState<Note[]>();
  const [error, setError] = useState('');

  useEffect(() => {
    void supabase.from('book_notes').select('*, books(title)').order('updated_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => (error ? setError('Could not load your notes.') : setNotes(data as Note[])));
  }, []);

  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!notes) return <Spinner />;
  const found = notes.filter((n) => (!get('kind') || n.kind === get('kind')) && matches(get('q'), n.body, n.chapter, n.books?.title));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Search" type="search" placeholder="Note, chapter or book" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
          <Select label="Type" value={get('kind')} onChange={(e) => set({ kind: e.target.value })}>
            <option value="">All</option>{Object.entries(NOTE_KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </div>
      </Card>
      <Card>
        {found.length === 0 ? <Empty>No notes to show.</Empty> : (
          <ul className="divide-y divide-line">
            {found.map((n) => (
              <li key={n.id}>
                <Link to={`/library/${n.book_id}`} className="block py-3 text-sm hover:bg-bg-2">
                  <span className="block text-xs text-muted">
                    {NOTE_KINDS[n.kind]} · {n.books?.title}{n.chapter && ` · ${n.chapter}`}{n.page && ` · page ${n.page}`}
                  </span>
                  {n.body && <span className="block break-words whitespace-pre-wrap">{n.body}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Resources() {
  const admin = useAuth().profile!.role === 'admin';
  const toast = useToast();
  const [items, setItems] = useState<Resource[]>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('shared_resources').select('id, title, body, url')
      .eq('kind', 'resource').order('created_at', { ascending: false });
    if (error) return setError('Could not load shared resources.');
    setItems(data as Resource[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const text = (name: string) => String(form.get(name) ?? '').trim() || null;
    const url = text('url');
    if (!text('title')) return setError('Enter a title.');
    if (url && !/^https?:\/\//i.test(url)) return setError('The link must start with http:// or https://');
    setBusy(true);
    setError('');
    const saved = await supabase.from('shared_resources').insert({ kind: 'resource', title: text('title'), url, body: text('body') });
    setBusy(false);
    if (saved.error) return setError(saved.error.message);
    element.reset();
    toast('Resource published');
    await load();
  }

  async function remove(item: Resource) {
    if (!window.confirm(`Remove "${item.title}" for everyone?`)) return;
    const { error } = await supabase.from('shared_resources').delete().eq('id', item.id);
    if (error) return setError('Could not remove this resource.');
    await load();
  }

  if (!items) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {admin && (
        <Card title="Publish a resource">
          <form onSubmit={add} className="grid gap-3 sm:grid-cols-2">
            <Input label="Resource title" name="title" maxLength={200} required />
            <Input label="Link" name="url" type="url" maxLength={500} placeholder="https://" />
            <div className="sm:col-span-2"><Input label="Short description" name="body" maxLength={500} /></div>
            <Button type="submit" busy={busy} className="justify-self-start">Publish</Button>
          </form>
        </Card>
      )}
      <ErrorNote>{error}</ErrorNote>
      <Card>
        {items.length === 0 ? <Empty>No shared resources yet.</Empty> : (
          <ul className="divide-y divide-line">
            {items.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0 break-words">
                  {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="font-medium text-accent">{r.title}</a> : <span className="font-medium">{r.title}</span>}
                  {r.body && <p className="text-muted">{r.body}</p>}
                </div>
                {admin && <Button variant="danger" onClick={() => remove(r)}>Remove</Button>}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function LibraryPage() {
  const { get, set } = useQuery();
  const view = ['notes', 'resources'].includes(get('view')) ? get('view') : 'books';
  return (
    <>
      <PageHeader title="Trading Library" action={<Link to="/library/new" className={primaryLink}>Add book</Link>} />
      <div className="mb-3">
        <Tabs label="Library view" value={view} options={[['books', 'Books'], ['notes', 'My notes'], ['resources', 'Resources']]}
          onChange={(v) => set({ view: v === 'books' ? '' : v, q: '', kind: '' })} />
      </div>
      {view === 'books' ? <Books /> : view === 'notes' ? <Notes /> : <Resources />}
    </>
  );
}
