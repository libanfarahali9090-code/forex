import { ArrowDown, ArrowUp, FileText, Pencil, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, Card, Empty, ErrorNote, Input, Spinner, useToast } from '../../components/ui';
import { groupCourses, youtubeId, type Lesson } from '../../lib/courses';
import { supabase } from '../../lib/supabase';
import { thumbnail } from '../library/CoursesView';
import { useLessons } from '../library/lessons';

const blank = { id: '', url: '', title: '', course: '', body: '' };
const icon = 'grid size-11 shrink-0 place-items-center rounded-md text-muted hover:text-text disabled:opacity-30';

export default function CourseManager() {
  const toast = useToast();
  const { data, error: loadError, load } = useLessons();
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data) return loadError ? <ErrorNote>{loadError}</ErrorNote> : <Spinner />;

  const { lessons, grouped } = data;
  const groups = groupCourses(lessons);
  const video = youtubeId(form.url.trim());
  const set = (key: keyof typeof blank) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    const url = form.url.trim();
    const title = form.title.trim();
    const course = form.course.trim() || null;
    if (!/^https?:\/\//i.test(url)) return setError('The link must start with http:// or https://');
    if (!title) return setError('Enter a title.');
    const old = lessons.find((l) => l.id === form.id);
    // A new lesson, or one moved to another course, goes to the end.
    const last = Math.max(0, ...lessons.filter((l) => (l.course ?? null) === course).map((l) => l.position ?? 0));
    const row = {
      kind: 'resource', title, url, body: form.body.trim() || null,
      ...(grouped && { course, position: old && (old.course ?? null) === course ? old.position : last + 1 }),
    };
    setBusy(true);
    setError('');
    const result = form.id
      ? await supabase.from('shared_resources').update(row).eq('id', form.id).select('id').single()
      : await supabase.from('shared_resources').insert(row);
    setBusy(false);
    if (result.error) return setError('The lesson could not be saved.');
    toast(form.id ? 'Lesson updated' : 'Lesson added');
    // The course stays filled in, ready for the next lesson.
    setForm({ ...blank, course: form.id ? '' : form.course });
    await load();
  }

  async function move(list: Lesson[], from: number, by: number) {
    const order = [...list];
    order.splice(from + by, 0, ...order.splice(from, 1));
    setBusy(true);
    const results = await Promise.all(order.map((l, i) => supabase.from('shared_resources').update({ position: i + 1 }).eq('id', l.id)));
    setError(results.some((r) => r.error) ? 'The order could not be saved.' : '');
    await load();
    setBusy(false);
  }

  async function remove(lesson: Lesson) {
    if (!window.confirm(`Remove "${lesson.title}" for everyone?`)) return;
    const { error } = await supabase.from('shared_resources').delete().eq('id', lesson.id);
    if (error) return setError('The lesson could not be removed.');
    if (form.id === lesson.id) setForm(blank);
    await load();
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[22rem_minmax(0,1fr)] xl:items-start">
      <Card title={form.id ? 'Edit lesson' : 'Add lesson'}>
        {!grouped && <p className="mb-3 rounded-md bg-warn/15 p-3 text-xs text-warn">To group lessons into courses, run 20270102000012_courses.sql in Supabase.</p>}
        <form onSubmit={save} className="grid gap-3">
          <Input label="YouTube or course link" type="url" maxLength={500} placeholder="https://" value={form.url} onChange={set('url')} required />
          {video && <img src={thumbnail(video)} alt="Video preview" className="aspect-video w-full rounded-lg object-cover" />}
          <Input label="Title" maxLength={200} value={form.title} onChange={set('title')} required />
          {grouped && (
            <>
              <Input label="Course" list="course-names" maxLength={120} placeholder="e.g. Risk management" value={form.course} onChange={set('course')} />
              <datalist id="course-names">{groups.filter((g) => g.course).map((g) => <option key={g.course} value={g.course} />)}</datalist>
            </>
          )}
          <Input label="Short note (optional)" maxLength={500} value={form.body} onChange={set('body')} />
          <ErrorNote>{error}</ErrorNote>
          <div className="flex gap-2">
            <Button type="submit" busy={busy}>{form.id ? 'Save' : 'Add lesson'}</Button>
            {form.id && <Button type="button" variant="secondary" onClick={() => setForm(blank)}>Cancel</Button>}
          </div>
        </form>
      </Card>

      <div className="grid min-w-0 gap-3">
        {lessons.length === 0 ? <Card><Empty>No lessons yet.</Empty></Card> : groups.map((g) => (
          <Card key={g.course} title={`${g.course || 'Other links'} (${g.lessons.length})`}>
            <ul className="divide-y divide-line">
              {g.lessons.map((l, i) => {
                const id = youtubeId(l.url);
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-3 py-2">
                    {id ? <img src={thumbnail(id)} alt="" loading="lazy" className="aspect-video w-20 shrink-0 rounded-md object-cover" />
                      : <span aria-hidden className="grid aspect-video w-20 shrink-0 place-items-center rounded-md bg-bg-2 text-muted"><FileText className="size-4" /></span>}
                    <span className="min-w-0 flex-1 text-sm font-medium break-words">{l.title}</span>
                    <span className="flex w-full justify-end sm:w-auto">
                      {grouped && (
                        <>
                          <button type="button" className={icon} aria-label={`Move ${l.title} up`} disabled={busy || i === 0} onClick={() => move(g.lessons, i, -1)}><ArrowUp className="size-4" /></button>
                          <button type="button" className={icon} aria-label={`Move ${l.title} down`} disabled={busy || i === g.lessons.length - 1} onClick={() => move(g.lessons, i, 1)}><ArrowDown className="size-4" /></button>
                        </>
                      )}
                      <button type="button" className={icon} aria-label={`Edit ${l.title}`}
                        onClick={() => { setError(''); setForm({ id: l.id, url: l.url ?? '', title: l.title, course: l.course ?? '', body: l.body ?? '' }); window.scrollTo({ top: 0 }); }}><Pencil className="size-4" /></button>
                      <button type="button" className={`${icon} hover:text-danger`} aria-label={`Remove ${l.title}`} onClick={() => remove(l)}><Trash2 className="size-4" /></button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}
