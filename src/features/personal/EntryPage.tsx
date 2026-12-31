import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { plainLink } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Modal, PageHeader, Spinner, useToast } from '../../components/ui';
import { signedLinks } from '../../lib/files';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { attachmentName, deleteEntry, fieldLabel, FIELDS, KINDS, type Entry } from './data';

export default function EntryPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [entry, setEntry] = useState<Entry | null>();
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.from('journal_entries').select('*').eq('id', id!).eq('owner_id', profile.id).maybeSingle()
      .then(async ({ data, error }) => {
        if (error && error.code !== '22P02') return setError('Could not load this entry.');
        const found = data as Entry | null;
        setEntry(found);
        if (!found) return;
        try {
          setLinks(await signedLinks('journal', found.attachment_paths));
        } catch {
          setError('The attachments could not be loaded.');
        }
      });
  }, [id, profile.id]);

  async function remove() {
    setBusy(true);
    try {
      await deleteEntry(entry!);
      toast('Entry deleted');
      navigate('/personal', { replace: true });
    } catch {
      setError('Could not delete this entry.');
      setConfirming(false);
      setBusy(false);
    }
  }

  if (entry === undefined) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (entry === null) return <Empty>Entry not found. <Link to="/personal" className="text-accent">Back to your journal</Link></Empty>;

  return (
    <>
      <Link to="/personal" className="mb-2 inline-block py-2 text-sm text-accent tap">Back to your journal</Link>
      <PageHeader title={entry.title} action={(
        <div className="flex gap-2">
          <Link to="edit" className={plainLink}>Edit</Link>
          <Button variant="danger" onClick={() => setConfirming(true)}>Delete</Button>
        </div>
      )} />
      <p className="-mt-3 mb-4 text-sm text-muted">{formatDate(entry.entry_date)} · {KINDS[entry.kind]}</p>
      <ErrorNote>{error}</ErrorNote>
      <div className="grid gap-4 md:grid-cols-2">
        {FIELDS.filter(([f]) => entry[f]).map(([f, label]) => (
          <Card key={f} title={fieldLabel(f, label, entry.kind)}><p className="text-sm break-words whitespace-pre-wrap">{entry[f]}</p></Card>
        ))}
        {entry.attachment_paths.length > 0 && (
          <Card title="Attachments">
            <ul className="grid gap-1 text-sm">
              {entry.attachment_paths.map((path) => (
                <li key={path}>
                  <a href={links[path]} target="_blank" rel="noreferrer" className="inline-block py-1 break-all text-accent tap">{attachmentName(path)}</a>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      {confirming && (
        <Modal title="Delete entry?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-sm text-muted">This permanently removes the entry and its attachments.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
            <Button variant="danger" busy={busy} onClick={remove}>Delete permanently</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
