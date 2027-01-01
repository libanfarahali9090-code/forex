import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { TEMPLATES } from '../../lib/propfirm';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { periodRange, todayIn } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { INSTRUMENTS } from '../journal/data';
import { accountOf, ACCOUNTS, MONTHS, STATUSES, type Project } from './data';
import { useFirms } from './prop';
import { plainLink } from './shared';

const range = (year: string, month: string) =>
  periodRange(month ? 'month' : 'year', `${year}-${(month || '01').padStart(2, '0')}-01`);

function Editor({ project, records }: { project: Project | null; records: number }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const lastYear = String(Number(todayIn(profile.timezone).slice(0, 4)) - 1);
  const [v, setV] = useState(() => {
    const year = String(project?.year ?? lastYear);
    const month = String(project?.month ?? (project ? '' : '1'));
    const dates = project ? { from: project.start_date, to: project.end_date } : range(year, month);
    return {
      name: project?.name ?? '',
      year,
      month,
      instrument: project?.instrument ?? 'EURUSD',
      strategy: project?.strategy ?? '',
      start_date: dates.from,
      end_date: dates.to,
      status: project?.status ?? 'planned',
      description: project?.description ?? '',
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const asked = useSearchParams()[0].get('account') === 'prop' ? 'prop' : 'personal';
  const [account, setAccount] = useState(project ? accountOf(project) : asked);
  // A saved rule set's id, or a template's name.
  const [rules, setRules] = useState(project?.prop_firm_id ?? '');
  const { firms, missing } = useFirms(profile.id);
  const unsaved = TEMPLATES.filter((t) => t.name !== 'My own rules' && !firms?.some((f) => f.name === t.name));

  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: { target: { value: string } }) => setV((old) => {
      const next = { ...old, [name]: e.target.value };
      // Choosing a year or month fills in its first and last day.
      if ((name === 'year' || name === 'month') && /^\d{4}$/.test(next.year)) {
        const dates = range(next.year, next.month);
        next.start_date = dates.from;
        next.end_date = dates.to;
      }
      return next;
    }),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!v.name.trim() || !v.strategy.trim()) return setError('Project name and strategy are required.');
    const allowed = range(v.year, v.month);
    if (v.start_date > v.end_date) return setError('The start date is after the end date.');
    if (v.start_date < allowed.from || v.end_date > allowed.to) {
      return setError(`Dates must fall inside ${v.month ? `${MONTHS[Number(v.month) - 1]} ` : ''}${v.year}.`);
    }
    if (account === 'prop' && !missing && !rules) return setError('Choose the prop firm rules to test against.');
    setBusy(true);
    setError('');
    if (project && records) {
      const outside = await supabase.from('backtest_trades').select('id', { count: 'exact', head: true })
        .eq('project_id', project.id).or(`historical_date.lt.${v.start_date},historical_date.gt.${v.end_date}`);
      if (outside.error || outside.count) {
        setBusy(false);
        return setError(outside.error?.message ?? `${outside.count} saved records fall outside these dates.`);
      }
    }
    let firm: string | null = account === 'prop' ? rules : null;
    const template = TEMPLATES.find((t) => t.name === firm);
    if (template) {
      const added = await supabase.from('prop_firms').insert(template).select('id').single();
      if (added.error) {
        setBusy(false);
        return setError('Could not save these rules.');
      }
      firm = added.data.id as string;
      // A retry after a failed save uses the rules just added.
      setRules(firm);
    }
    const row = {
      ...(missing ? {} : { prop_firm_id: firm }),
      name: v.name.trim(),
      year: Number(v.year),
      month: v.month ? Number(v.month) : null,
      instrument: v.instrument,
      strategy: v.strategy.trim(),
      start_date: v.start_date,
      end_date: v.end_date,
      status: v.status,
      description: v.description.trim() || null,
    };
    const saved = project
      ? await supabase.from('backtest_projects').update(row).eq('id', project.id).select('id').single()
      : await supabase.from('backtest_projects').insert(row).select('id').single();
    setBusy(false);
    if (saved.error) return setError(saved.error.message);
    toast('Project saved');
    navigate(`/backtest/${saved.data.id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!missing && (
            <Select label="Account type" value={account} onChange={(e) => setAccount(e.target.value as typeof account)}>
              {Object.entries(ACCOUNTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          )}
          {!missing && account === 'prop' && (
            <Select label="Prop firm rules" value={rules} onChange={(e) => setRules(e.target.value)}>
              <option value="">Choose rules</option>
              {firms && firms.length > 0 && <optgroup label="My rule sets">{firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</optgroup>}
              {unsaved.length > 0 && <optgroup label="Templates">{unsaved.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}</optgroup>}
            </Select>
          )}
          <Input label="Project name" required maxLength={160} {...bind('name')} />
          <Input label="Strategy" required maxLength={120} {...bind('strategy')} />
          <Select label="Instrument" {...bind('instrument')} disabled={records > 0}>
            {INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}
          </Select>
          <Input label="Year" type="number" required min="1970" max="2100" {...bind('year')} />
          <Select label="Month" {...bind('month')}>
            <option value="">Multi-month</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
          <Select label="Status" {...bind('status')}>
            {Object.entries(STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Input label="Start date" type="date" required {...bind('start_date')} />
          <Input label="End date" type="date" required {...bind('end_date')} />
          <Input label="Owner" value={profile.full_name || profile.email} readOnly disabled />
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 lg:col-span-3">
            Description
            <textarea rows={3} maxLength={2000} {...bind('description')} className="w-full rounded-md border border-line bg-bg-2 p-3 text-base font-normal md:text-sm" />
          </label>
        </div>
        {records > 0 && <p className="mt-3 text-xs text-muted">The instrument is locked because this project has records.</p>}
      </Card>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Link to={project ? `/backtest/${project.id}` : account === 'prop' ? '/backtest?account=prop' : '/backtest'} className={plainLink}>Cancel</Link>
        <Button type="submit" busy={busy}>Save project</Button>
      </div>
    </form>
  );
}

export default function ProjectFormPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ project: Project | null; records: number } | undefined>(
    id ? undefined : { project: null, records: 0 },
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    void Promise.all([
      supabase.from('backtest_projects').select('*').eq('id', id).eq('owner_id', profile.id).maybeSingle(),
      supabase.from('backtest_trades').select('id', { count: 'exact', head: true }).eq('project_id', id),
    ]).then(([p, c]) => {
      if (p.error || c.error || !p.data) return setError('Project not found.');
      setData({ project: p.data as Project, records: c.count ?? 0 });
    });
  }, [id, profile.id]);

  return (
    <>
      <PageHeader title={id ? 'Edit project' : 'New backtesting project'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
