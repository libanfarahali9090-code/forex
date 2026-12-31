import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { plainLink, TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { removeFiles, upload } from '../../lib/files';
import { todayIn } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import {
  attachmentName, attachmentPath, checkAttachment, fieldLabel, FIELDS, KINDS, MAX_ATTACHMENTS, type Entry, type EntryKind,
} from './data';

function Editor({ entry }: { entry: Entry | null }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? 'daily');
  const [files, setFiles] = useState<File[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  // Set once the row exists, so a retry after a failed upload does not create a second entry.
  const [savedId, setSavedId] = useState(entry?.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const kept = (entry?.attachment_paths ?? []).filter((p) => !removed.includes(p));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim() || null;
    if (!text('title')) return setError('Enter a title.');
    if (kept.length + files.length > MAX_ATTACHMENTS) return setError(`An entry can hold ${MAX_ATTACHMENTS} attachments.`);
    const row = {
      entry_date: text('entry_date'),
      kind,
      title: text('title'),
      ...Object.fromEntries(FIELDS.map(([f]) => [f, text(f)])),
    };
    setBusy(true);
    setError('');
    const saved = savedId
      ? await supabase.from('journal_entries').update(row).eq('id', savedId).select('id').single()
      : await supabase.from('journal_entries').insert(row).select('id').single();
    if (saved.error) {
      setBusy(false);
      return setError(saved.error.message);
    }
    const id = saved.data.id as string;
    setSavedId(id);
    const added: string[] = [];
    try {
      for (const file of files) added.push(await upload('journal', attachmentPath(profile.id, id, file), file));
      const { error } = await supabase.from('journal_entries').update({ attachment_paths: [...kept, ...added] }).eq('id', id);
      if (error) throw error;
    } catch {
      await removeFiles('journal', added);
      setBusy(false);
      return setError('Your writing was saved, but the attachments did not upload. Check your connection and save again.');
    }
    await removeFiles('journal', removed);
    toast('Entry saved');
    navigate(`/personal/${id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Date" name="entry_date" type="date" required defaultValue={entry?.entry_date ?? todayIn(profile.timezone)} />
          <Select label="Type" value={kind} onChange={(e) => setKind(e.target.value as EntryKind)}>
            {Object.entries(KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
          <div className="sm:col-span-2"><Input label="Title" name="title" defaultValue={entry?.title} maxLength={200} required /></div>
          {FIELDS.map(([f, label]) => <TextArea key={f} label={fieldLabel(f, label, kind)} name={f} defaultValue={entry?.[f] ?? ''} />)}
        </div>
      </Card>
      <Card title="Private attachments">
        {entry?.attachment_paths.map((path) => (
          <label key={path} className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
            <input type="checkbox" className="size-4 shrink-0" checked={removed.includes(path)}
              onChange={(e) => setRemoved(e.target.checked ? [...removed, path] : removed.filter((p) => p !== path))} />
            <span className="min-w-0 break-all">Remove {attachmentName(path)}</span>
          </label>
        ))}
        <label className="mt-2 grid gap-1.5 text-sm font-medium">
          Add files
          <input type="file" multiple accept="image/png,image/jpeg,image/webp,application/pdf"
            className="min-h-11 w-full min-w-0 text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9"
            onChange={(e) => {
              const chosen = [...(e.target.files ?? [])];
              const problem = chosen.map(checkAttachment).find(Boolean) ?? '';
              setError(problem);
              if (problem) e.target.value = '';
              setFiles(problem ? [] : chosen);
            }} />
          <span className="text-xs font-normal text-muted">Images or PDF, up to 10 MB each, {MAX_ATTACHMENTS} per entry.</span>
        </label>
      </Card>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Link to={entry ? `/personal/${entry.id}` : '/personal'} className={plainLink}>Cancel</Link>
        <Button type="submit" busy={busy}>Save entry</Button>
      </div>
    </form>
  );
}

export default function EntryFormPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ entry: Entry | null }>();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return setData({ entry: null });
    void supabase.from('journal_entries').select('*').eq('id', id).eq('owner_id', profile.id).maybeSingle().then(({ data }) => {
      if (!data) return setError('Entry not found.');
      setData({ entry: data as Entry });
    });
  }, [id, profile.id]);

  return (
    <>
      <PageHeader title={id ? 'Edit entry' : 'New entry'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
