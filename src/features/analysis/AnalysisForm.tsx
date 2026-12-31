import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { plainLink, TextArea } from '../../components/research';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { todayIn } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { checkImage } from '../journal/data';
import { FIELDS, PAIRS, setChart, type Analysis, type Field, type Template } from './data';

const blank = () => Object.fromEntries(FIELDS.map(([f]) => [f, ''])) as Record<Field, string>;

function Editor({ analysis, templates }: { analysis: Analysis | null; templates: Template[] }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const [meta, setMeta] = useState({
    analysis_date: analysis?.analysis_date ?? todayIn(profile.timezone),
    instrument: analysis?.instrument ?? (PAIRS.includes(params.get('instrument') ?? '') ? params.get('instrument')! : PAIRS[0]),
    period: analysis?.period ?? 'daily',
    visibility: analysis?.visibility ?? 'private',
  });
  const [text, setText] = useState(() => {
    const values = blank();
    if (analysis) for (const [f] of FIELDS) values[f] = analysis[f] ?? '';
    return values;
  });
  const [file, setFile] = useState<File>();
  const [remove, setRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Set once a new row exists, so a retry after a failed upload does not duplicate it.
  const [saved, setSaved] = useState(analysis);

  const bind = (name: keyof typeof meta) => ({
    name,
    value: meta[name],
    onChange: (e: { target: { value: string } }) => setMeta((old) => ({ ...old, [name]: e.target.value })),
  });

  /** Fills empty fields only, so typed text is never lost. */
  function applyTemplate(id: string) {
    const template = templates.find((t) => t.id === id);
    if (!template) return;
    setMeta((old) => ({ ...old, period: template.period }));
    setText((old) => {
      const next = { ...old };
      for (const [f] of FIELDS) if (!next[f]) next[f] = template.content[f] ?? '';
      return next;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (FIELDS.every(([f]) => !text[f].trim()) && !file && !saved?.screenshot_path) return setError('Write at least one field or add a screenshot.');
    setBusy(true);
    setError('');
    const row = { ...meta, ...Object.fromEntries(FIELDS.map(([f]) => [f, text[f].trim() || null])) };
    const response = saved
      ? await supabase.from('market_analyses').update(row).eq('id', saved.id).select().single()
      : await supabase.from('market_analyses').insert(row).select().single();
    if (response.error) {
      setBusy(false);
      return setError(response.error.message);
    }
    const current = response.data as Analysis;
    setSaved(current);
    try {
      if (file || remove) await setChart(current, profile.id, file ?? null);
    } catch {
      setBusy(false);
      return setError('The analysis was saved, but the screenshot did not upload. Press Save to try again.');
    }
    toast('Analysis saved');
    navigate(`/analysis/${current.id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Analysis date" type="date" required {...bind('analysis_date')} />
          <Select label="Instrument" {...bind('instrument')}>{PAIRS.map((p) => <option key={p}>{p}</option>)}</Select>
          <Select label="Period" {...bind('period')}><option value="daily">Daily</option><option value="weekly">Weekly</option></Select>
          <Select label="Visibility" {...bind('visibility')} disabled={!profile.can_share_analysis && meta.visibility === 'private'}>
            <option value="private">Private</option><option value="shared">Shared with all traders</option>
          </Select>
          {templates.length > 0 && (
            <Select label="Start from template" value="" onChange={(e) => applyTemplate(e.target.value)}>
              <option value="">Choose…</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          )}
        </div>
        {meta.visibility === 'shared' && <p className="mt-3 text-xs text-muted">Every active trader can read all fields, including review notes, and see the screenshot.</p>}
        {!profile.can_share_analysis && <p className="mt-3 text-xs text-muted">Sharing is turned off for your account.</p>}
      </Card>
      <Card>
        <div className="grid gap-4 md:grid-cols-2">
          {FIELDS.map(([f, label]) => (
            <TextArea key={f} label={label} value={text[f]} onChange={(e) => setText((old) => ({ ...old, [f]: e.target.value }))} />
          ))}
        </div>
      </Card>
      <Card title="Screenshot">
        <label className="grid gap-1.5 text-sm font-medium">
          Chart screenshot
          <input type="file" accept="image/png,image/jpeg,image/webp"
            className="min-h-11 w-full min-w-0 text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              const problem = chosen ? checkImage(chosen) : '';
              setError(problem);
              if (problem) e.target.value = '';
              setFile(problem ? undefined : chosen);
            }} />
        </label>
        <p className="mt-1 text-xs text-muted">PNG, JPEG or WebP, up to 5 MB.</p>
        {saved?.screenshot_path && !file && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
            Remove current screenshot
          </label>
        )}
      </Card>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Link to={saved ? `/analysis/${saved.id}` : `/analysis?instrument=${meta.instrument}`} className={plainLink}>Cancel</Link>
        <Button type="submit" busy={busy}>Save analysis</Button>
      </div>
    </form>
  );
}

export default function AnalysisFormPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ analysis: Analysis | null; templates: Template[] }>();
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      id ? supabase.from('market_analyses').select('*').eq('id', id).eq('owner_id', profile.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      supabase.from('analysis_templates').select('id, name, period, content').order('name'),
    ]).then(([a, t]) => {
      if (a.error || (id && !a.data)) return setError('Analysis not found, or you cannot edit it.');
      // Templates are optional: the form still works if they cannot be loaded.
      setData({ analysis: a.data as Analysis | null, templates: (t.data as Template[] | null) ?? [] });
    });
  }, [id, profile.id]);

  return (
    <>
      <PageHeader title={id ? 'Edit analysis' : 'New analysis'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
