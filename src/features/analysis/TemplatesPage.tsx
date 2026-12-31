import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { supabase } from '../../lib/supabase';
import { FIELDS, TEMPLATE_SETUP, type Template } from './data';

const fresh: Omit<Template, 'id'> & { id?: string } = { name: '', period: 'daily', content: {} };

export default function TemplatesPage() {
  const toast = useToast();
  const [templates, setTemplates] = useState<Template[]>();
  const [draft, setDraft] = useState(fresh);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('analysis_templates').select('id, name, period, content').order('name');
    // PGRST205 / 42P01: the table has not been created yet.
    if (error) setError(error.code === 'PGRST205' || error.code === '42P01' ? TEMPLATE_SETUP : 'Could not load templates.');
    setTemplates((data as Template[] | null) ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return setError('Give the template a name.');
    setBusy(true);
    setError('');
    const row = { name: draft.name.trim(), period: draft.period, content: draft.content };
    const { error } = draft.id
      ? await supabase.from('analysis_templates').update(row).eq('id', draft.id)
      : await supabase.from('analysis_templates').insert(row);
    if (error) setError(error.message);
    else {
      setDraft(fresh);
      await load();
      toast('Template saved');
    }
    setBusy(false);
  }

  async function remove(t: Template) {
    if (!window.confirm(`Delete the template "${t.name}"?`)) return;
    const { error } = await supabase.from('analysis_templates').delete().eq('id', t.id);
    if (error) return setError(error.message);
    if (draft.id === t.id) setDraft(fresh);
    await load();
    toast('Template deleted');
  }

  return (
    <>
      <Link to="/analysis" className="mb-2 inline-block py-2 text-sm text-accent tap">Back to analysis</Link>
      <PageHeader title="Analysis templates" />
      <div className="grid gap-4">
        <Card title="Saved templates">
          {!templates ? <Spinner /> : templates.length === 0 ? <Empty>No templates yet.</Empty> : (
            <ul className="divide-y divide-line">
              {templates.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 break-words">{t.name} <span className="text-muted capitalize">· {t.period}</span></span>
                  <span className="flex gap-2">
                    <Button variant="secondary" onClick={() => setDraft(t)}>Edit</Button>
                    <Button variant="danger" onClick={() => remove(t)}>Delete</Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={draft.id ? 'Edit template' : 'New template'}>
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Template name" maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <Select label="Period" value={draft.period} onChange={(e) => setDraft({ ...draft, period: e.target.value as Template['period'] })}>
                <option value="daily">Daily</option><option value="weekly">Weekly</option>
              </Select>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {FIELDS.map(([f, label]) => (
                <TextArea key={f} label={label} rows={2} maxLength={1000} value={draft.content[f] ?? ''}
                  onChange={(e) => setDraft({ ...draft, content: { ...draft.content, [f]: e.target.value } })} />
              ))}
            </div>
            <ErrorNote>{error}</ErrorNote>
            <div className="flex gap-2">
              <Button type="submit" busy={busy}>Save template</Button>
              {draft.id && <Button variant="secondary" onClick={() => setDraft(fresh)}>Cancel</Button>}
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
