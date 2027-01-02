import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Tabs } from '../records';
import CourseManager from './CourseManager';
import { TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, useToast } from '../../components/ui';
import { formatDate, supabase } from '../../lib/supabase';

const CATEGORY_KINDS = [['news', 'News categories'], ['research', 'Research categories'], ['library', 'Library categories']] as const;
type Category = { id: string; kind: string; name: string };
type Announcement = { id: string; title: string; body: string | null; created_at: string };

export default function ContentPage() {
  const toast = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('courses');

  const load = useCallback(async () => {
    const [c, a] = await Promise.all([
      supabase.from('categories').select('id, kind, name').order('name'),
      supabase.from('shared_resources').select('id, title, body, created_at').eq('kind', 'announcement').order('created_at', { ascending: false }),
    ]);
    if (c.error || a.error) return setError('Could not load shared content.');
    setCategories(c.data);
    setAnnouncements(a.data);
  }, []);
  useEffect(() => { void load(); }, [load]);

  /** Runs one change, then reloads. */
  async function run(action: PromiseLike<{ error: { code?: string } | null }>, done: string) {
    const { error } = await action;
    if (error) return setError(error.code === '23505' ? 'That name already exists.' : 'The change could not be saved.');
    setError('');
    toast(done);
    await load();
  }

  function add(e: FormEvent<HTMLFormElement>, kind: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (!name) return setError('Enter a name.');
    form.reset();
    void run(supabase.from('categories').insert({ kind, name }), 'Category added');
  }

  function rename(c: Category) {
    const name = window.prompt('New name', c.name)?.trim();
    if (name && name !== c.name) void run(supabase.from('categories').update({ name }).eq('id', c.id), 'Category renamed');
  }

  function announce(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const title = String(form.get('title') ?? '').trim();
    if (!title) return setError('Enter a title.');
    element.reset();
    void run(supabase.from('shared_resources').insert({ kind: 'announcement', title, body: String(form.get('body') ?? '').trim() || null }), 'Announcement published');
  }

  return (
    <>
      <PageHeader title="Content management" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs label="Content" value={tab} options={[['courses', 'Courses'], ['news', 'Announcements'], ['categories', 'Categories']]} onChange={setTab} />
        <Link to="/library?view=books" className="py-2 text-sm font-medium text-accent">Books (PDF)</Link>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        {tab === 'news' && (
        <Card title="Announcements">
          <form onSubmit={announce} className="grid gap-3">
            <Input label="Announcement title" name="title" maxLength={200} required />
            <TextArea label="Message" name="body" />
            <Button type="submit" className="justify-self-start">Publish announcement</Button>
          </form>
          {announcements.length === 0 ? <Empty>No announcements.</Empty> : (
            <ul className="mt-4 divide-y divide-line border-t border-line">
              {announcements.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0 break-words">
                    <span className="font-medium">{a.title}</span> <span className="text-xs text-muted">{formatDate(a.created_at)}</span>
                    {a.body && <p className="whitespace-pre-wrap text-muted">{a.body}</p>}
                  </div>
                  <Button variant="danger" onClick={() => window.confirm(`Remove "${a.title}"?`) && void run(supabase.from('shared_resources').delete().eq('id', a.id), 'Announcement removed')}>Remove</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        )}
        {tab === 'courses' && <CourseManager />}
        {tab === 'categories' && (
        <div className="grid gap-4 lg:grid-cols-3">
          {CATEGORY_KINDS.map(([kind, title]) => (
            <Card key={kind} title={title}>
              <form onSubmit={(e) => add(e, kind)} className="flex items-end gap-2">
                <div className="min-w-0 flex-1"><Input label={`New ${kind} category`} name="name" maxLength={80} required /></div>
                <Button type="submit">Add</Button>
              </form>
              <ul className="mt-3 divide-y divide-line">
                {categories.filter((c) => c.kind === kind).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-1 text-sm">
                    <span className="min-w-0 break-words">{c.name}</span>
                    <span className="flex shrink-0 gap-3">
                      <button type="button" className="py-2 text-accent" aria-label={`Rename ${c.name}`} onClick={() => rename(c)}>Rename</button>
                      <button type="button" className="py-2 text-danger" aria-label={`Delete ${c.name}`}
                        onClick={() => window.confirm(`Delete "${c.name}"? Items using it keep their other details.`) && void run(supabase.from('categories').delete().eq('id', c.id), 'Category deleted')}>Delete</button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
        )}
      </div>
    </>
  );
}
