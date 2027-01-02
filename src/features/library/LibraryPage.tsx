import { BookOpen, Bookmark, Check, FileText, Highlighter, NotebookPen, Plus, SlidersHorizontal, StickyNote, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pager, primaryLink, useQuery } from '../../components/research';
import { Card, Empty, ErrorNote, PageHeader, Select, Spinner } from '../../components/ui';
import { signedLinks } from '../../lib/files';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { Tabs } from '../records';
import CoursesView from './CoursesView';
import { NOTE_KINDS, STATUSES, type Book, type Note, type NoteKind } from './data';
import { Bar, Chips, PlainCover, SearchBox } from './parts';

const PAGE = 12;
const matches = (term: string, ...values: (string | null | undefined)[]) =>
  !term || values.some((v) => v?.toLowerCase().includes(term.toLowerCase()));

function Books() {
  const profile = useAuth().profile!;
  const { get, set } = useQuery();
  const [data, setData] = useState<{ books: Book[]; covers: Record<string, string>; categories: { id: string; name: string }[] }>();
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState<boolean>();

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

  const statusOf = (b: Book) => b.reading_progress?.[0]?.status ?? 'to_read';
  const matched = data.books.filter((b) =>
    matches(get('q'), b.title, b.author) &&
    (!get('category') || b.category_id === get('category')) &&
    (!get('shelf') || (get('shelf') === 'shared' ? b.is_shared : !b.is_shared && b.owner_id === profile.id)));
  const found = matched.filter((b) => !get('status') || statusOf(b) === get('status'));
  const page = Math.min(Math.max(0, Number(get('page')) || 0), Math.max(0, Math.ceil(found.length / PAGE) - 1));
  const active = Number(Boolean(get('category'))) + Number(Boolean(get('shelf')));
  const open = showFilters ?? active > 0;
  const unfiltered = !get('q') && !get('status') && !active;
  const current = unfiltered && page === 0 ? data.books.filter((b) => statusOf(b) === 'reading').slice(0, 6) : [];
  const cover = (b: Book) => (b.cover_path && data.covers[b.cover_path]
    ? <img src={data.covers[b.cover_path]} alt="" loading="lazy" className="size-full object-cover" />
    : <PlainCover id={b.id} title={b.title} />);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {current.length > 0 && (
        <section aria-label="Continue reading">
          <h2 className="mb-2 text-sm font-semibold">Continue reading</h2>
          <ul className="flex snap-x gap-3 overflow-x-auto pb-1">
            {current.map((b) => (
              <li key={b.id} className="w-64 max-w-[85%] shrink-0 snap-start">
                <Link to={`/library/${b.id}`} className="flex gap-3 rounded-2xl border border-line bg-card p-3 shadow-card hover:border-accent">
                  <span className="block aspect-3/4 w-14 shrink-0 overflow-hidden rounded-md [&>span]:p-1 [&>span>span]:text-[8px]">{cover(b)}</span>
                  <span className="grid min-w-0 flex-1 content-center gap-2">
                    <span className="truncate text-sm font-semibold">{b.title}</span>
                    <Bar value={b.reading_progress![0]!.progress} />
                    <span className="text-xs text-muted tabular-nums">{b.reading_progress![0]!.progress}%</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-2">
        <div className="flex gap-2">
          <SearchBox label="Search title or author" value={get('q')} onChange={(q) => set({ q })} />
          <button type="button" aria-expanded={open} aria-label={active ? `Filters, ${active} on` : 'Filters'} onClick={() => setShowFilters(!open)}
            className={`relative grid size-11 shrink-0 place-items-center rounded-xl border bg-card shadow-card ${active ? 'border-accent text-accent' : 'border-line text-muted'}`}>
            <SlidersHorizontal className="size-4" aria-hidden />
            {active > 0 && <span aria-hidden className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-accent-btn text-[10px] text-on-accent">{active}</span>}
          </button>
        </div>
        {open && (
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-card p-3">
            <Select label="Category" value={get('category')} onChange={(e) => set({ category: e.target.value })}>
              <option value="">All</option>{data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select label="Shelf" value={get('shelf')} onChange={(e) => set({ shelf: e.target.value })}>
              <option value="">Everything</option><option value="shared">Shared books</option><option value="mine">My uploads</option>
            </Select>
          </div>
        )}
        <Chips label="Reading status" value={get('status')} onChange={(status) => set({ status })}
          options={[{ value: '', label: 'All', count: matched.length },
            ...Object.entries(STATUSES).map(([value, label]) => ({ value, label, count: matched.filter((b) => statusOf(b) === value).length }))]} />
      </div>

      {found.length === 0 ? (
        <Card>
          <div className="grid justify-items-center gap-3 py-6">
            <BookOpen className="size-10 text-muted" aria-hidden />
            <Empty>{data.books.length ? 'No books match these filters.' : 'No books yet. Add your first one.'}</Empty>
          </div>
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {found.slice(page * PAGE, page * PAGE + PAGE).map((b) => {
            const reading = b.reading_progress?.[0];
            const status = statusOf(b);
            return (
              <li key={b.id} className="min-w-0">
                <Link to={`/library/${b.id}`} className="group flex h-full flex-col gap-2">
                  <span className="relative block aspect-3/4 overflow-hidden rounded-xl border border-line shadow-card transition group-hover:-translate-y-1 group-hover:border-accent motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
                    {cover(b)}
                    {status === 'finished' && <span className="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-success text-white" title="Finished"><Check className="size-4" aria-hidden /><span className="sr-only">Finished</span></span>}
                    {b.is_shared && <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-black/60 text-white" title="Shared"><Users className="size-3.5" aria-hidden /><span className="sr-only">Shared</span></span>}
                  </span>
                  <span className="grid gap-1">
                    {status === 'reading' && <Bar value={reading?.progress ?? 0} />}
                    <span className="line-clamp-2 text-sm leading-snug font-semibold break-words">{b.title}</span>
                    <span className="truncate text-xs text-muted">{b.author || b.categories?.name || ''}</span>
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

const KINDS = {
  note: [StickyNote, 'bg-accent/15 text-accent'], highlight: [Highlighter, 'bg-warn/15 text-warn'],
  summary: [FileText, 'bg-info/15 text-info'], bookmark: [Bookmark, 'bg-danger/15 text-danger'],
} as const;
const SHORT: Partial<Record<NoteKind, string>> = { note: 'Notes' };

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
      <div className="grid gap-2">
        <div className="flex"><SearchBox label="Search notes" value={get('q')} onChange={(q) => set({ q })} /></div>
        <Chips label="Type" value={get('kind')} onChange={(kind) => set({ kind })}
          options={[{ value: '', label: 'All', count: notes.length },
            ...Object.entries(NOTE_KINDS).map(([value, label]) => ({ value, label: SHORT[value as NoteKind] ?? label, count: notes.filter((n) => n.kind === value).length }))]} />
      </div>
      {found.length === 0 ? (
        <Card>
          <div className="grid justify-items-center gap-3 py-6">
            <NotebookPen className="size-10 text-muted" aria-hidden />
            <Empty>No notes to show.</Empty>
          </div>
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {found.map((n) => {
            const [Icon, color] = KINDS[n.kind];
            return (
              <li key={n.id} className="min-w-0">
                <Link to={`/library/${n.book_id}`} className="flex h-full gap-3 rounded-2xl border border-line bg-card p-3 text-sm shadow-card hover:border-accent">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${color}`} title={NOTE_KINDS[n.kind]}>
                    <Icon className="size-4" aria-hidden /><span className="sr-only">{NOTE_KINDS[n.kind]}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{n.books?.title}</span>
                    {(n.chapter || n.page) && <span className="block text-xs text-muted">{[n.chapter, n.page && `p. ${n.page}`].filter(Boolean).join(' · ')}</span>}
                    {n.body && <span className="mt-1 line-clamp-4 break-words whitespace-pre-wrap text-muted">{n.body}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function LibraryPage() {
  const { get, set } = useQuery();
  const view = ['books', 'notes'].includes(get('view')) ? get('view') : 'resources';
  return (
    <>
      <PageHeader title="Trading Library" action={<Link to="/library/new" className={`${primaryLink} gap-2`}><Plus className="size-4" aria-hidden />Add book</Link>} />
      <div className="mb-3">
        <Tabs label="Library view" value={view} options={[['resources', 'Courses'], ['books', 'Books'], ['notes', 'My notes']]}
          onChange={(v) => set({ view: v === 'resources' ? '' : v, q: '', kind: '' })} />
      </div>
      {view === 'books' ? <Books /> : view === 'notes' ? <Notes /> : <CoursesView />}
    </>
  );
}
