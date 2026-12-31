import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { plainLink } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { todayIn } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { CURRENCIES, type NewsEvent } from './data';

function Editor({ event, categories }: { event: NewsEvent | null; categories: { id: string; name: string }[] }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim() || null;
    const url = text('source_url');
    if (!text('title')) return setError('Enter an event title.');
    if (url && !/^https?:\/\//i.test(url)) return setError('The source link must start with http:// or https://');
    const row = {
      title: text('title'),
      currency: text('currency'),
      category_id: text('category_id'),
      published_on: text('published_on'),
      importance: text('importance'),
      previous: text('previous'),
      forecast: text('forecast'),
      actual: text('actual'),
      source: text('source'),
      source_url: url,
      ...(profile.role === 'admin' ? { is_shared: form.get('is_shared') === 'on' } : {}),
    };
    setBusy(true);
    setError('');
    const saved = event
      ? await supabase.from('news_events').update(row).eq('id', event.id).select('id').single()
      : await supabase.from('news_events').insert(row).select('id').single();
    setBusy(false);
    if (saved.error) return setError(saved.error.message);
    toast('Event saved');
    navigate(`/news/${saved.data.id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <Input label="Event title" name="title" defaultValue={event?.title} maxLength={200} required />
          </div>
          <Select label="Currency" name="currency" defaultValue={event?.currency ?? 'USD'}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>
          <Input label="Publication date" name="published_on" type="date" required defaultValue={event?.published_on ?? todayIn(profile.timezone)} />
          <Select label="Importance" name="importance" defaultValue={event?.importance ?? 'medium'}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </Select>
          <Select label="Category" name="category_id" defaultValue={event?.category_id ?? ''}>
            <option value="">None</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Input label="Previous" name="previous" defaultValue={event?.previous ?? ''} maxLength={60} />
          <Input label="Forecast (expectation)" name="forecast" defaultValue={event?.forecast ?? ''} maxLength={60} />
          <Input label="Actual (published figure)" name="actual" defaultValue={event?.actual ?? ''} maxLength={60}
            hint="Leave empty until the figure is released." />
          <Input label="News source" name="source" defaultValue={event?.source ?? ''} maxLength={120} />
          <Input label="Source link" name="source_url" type="url" defaultValue={event?.source_url ?? ''} maxLength={500} placeholder="https://" />
          {profile.role === 'admin' && (
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2 lg:col-span-3">
              <input type="checkbox" name="is_shared" className="size-4" defaultChecked={event?.is_shared} />
              Publish to all traders
            </label>
          )}
        </div>
      </Card>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Link to={event ? `/news/${event.id}` : '/news'} className={plainLink}>Cancel</Link>
        <Button type="submit" busy={busy}>Save event</Button>
      </div>
    </form>
  );
}

export default function EventFormPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ event: NewsEvent | null; categories: { id: string; name: string }[] }>();
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      id ? supabase.from('news_events').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null, error: null }),
      supabase.from('categories').select('id, name').eq('kind', 'news').order('name'),
    ]).then(([e, c]) => {
      const event = e.data as NewsEvent | null;
      const editable = !id || (event && (event.is_shared ? profile.role === 'admin' : event.owner_id === profile.id));
      if (e.error || c.error || !editable) return setError('Event not found, or you cannot edit it.');
      setData({ event, categories: c.data ?? [] });
    });
  }, [id, profile.id, profile.role]);

  return (
    <>
      <PageHeader title={id ? 'Edit event' : 'Add event'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
