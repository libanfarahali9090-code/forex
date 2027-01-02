// A quiet room to study one trade: what was seen before it, and what happened after.
import { useCallback, useEffect, useState } from 'react';
import { CheckCheck, Eye, Plus, Save, type LucideIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, ErrorNote, PageHeader, Spinner, useToast } from '../../components/ui';
import { todayIn } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { removeAttachments, saveScreenshot, type Attachment, type Trade } from './data';
import { ResultText } from './JournalPage';
import { JournalShots, type Shots } from './JournalShots';

const NONE: Shots = { before: [], after: [] };

function Box({ icon: Icon, tint, title, hint, value, onChange }: {
  icon: LucideIcon; tint: string; title: string; hint: string; value: string; onChange: (v: string) => void;
}) {
  return (
    <Card>
      <label className="grid gap-3">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden className={`flex size-10 items-center justify-center rounded-lg ${tint}`}><Icon className="size-5" /></span>{title}
        </span>
        <textarea aria-label={title} rows={7} maxLength={5000} value={value} placeholder={hint} onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-line bg-bg-2 p-3 text-base md:text-sm" />
      </label>
    </Card>
  );
}

function Review({ trade, onSaved, onDirty }: { trade: Trade; onSaved: (t: Trade) => void; onDirty: (dirty: boolean) => void }) {
  const owner = useAuth().profile!.id;
  const toast = useToast();
  const [before, setBefore] = useState(trade.before_analysis ?? '');
  const [after, setAfter] = useState(trade.after_analysis ?? '');
  const [existing, setExisting] = useState<Attachment[]>();
  const [shots, setShots] = useState<Shots>(NONE);
  const [removed, setRemoved] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dirty = before !== (trade.before_analysis ?? '') || after !== (trade.after_analysis ?? '')
    || shots.before.length + shots.after.length + removed.length > 0;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);

  const pictures = useCallback(async () => {
    const { data, error } = await supabase.from('trade_attachments').select('*')
      .eq('trade_id', trade.id).eq('owner_id', owner).order('created_at');
    if (error) return setError('Could not load the pictures.');
    setExisting(data as Attachment[]);
  }, [trade.id, owner]);
  useEffect(() => { void pictures(); }, [pictures]);

  async function save() {
    setBusy(true);
    setError('');
    const text = { before_analysis: before.trim() || null, after_analysis: after.trim() || null };
    const saved = await supabase.from('trades').update(text).eq('id', trade.id).select('id').single();
    if (saved.error) {
      setBusy(false);
      // PGRST204: the columns are not in the database yet.
      return setError(saved.error.code === 'PGRST204'
        ? 'Saving needs the latest database update (20270102000011_trade_analysis.sql).' : 'Could not save. Try again.');
    }
    try {
      await removeAttachments(existing!.filter((a) => removed.includes(a.id)));
      setRemoved([]);
      for (const kind of ['before', 'after'] as const) {
        for (const file of shots[kind]) {
          await saveScreenshot(owner, trade.id, kind, file);
          // Dropped once uploaded, so that pressing Save again does not add it twice.
          setShots((old) => ({ ...old, [kind]: old[kind].filter((f) => f !== file) }));
        }
      }
      toast('Saved');
    } catch {
      setError('A picture did not upload. Press Save to try again.');
    }
    await pictures();
    setBefore(text.before_analysis ?? '');
    setAfter(text.after_analysis ?? '');
    onSaved({ ...trade, ...text });
    setBusy(false);
  }

  if (!existing) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <>
      <JournalShots existing={existing} shots={shots} setShots={setShots} removed={removed} setRemoved={setRemoved} setError={setError} />
      <div className="grid gap-4 md:grid-cols-2">
        <Box icon={Eye} tint="bg-info/15 text-info" title="Before" hint="Why this trade? Trend, levels, risk." value={before} onChange={setBefore} />
        <Box icon={CheckCheck} tint="bg-success/15 text-success" title="After" hint="What happened? What did I learn?" value={after} onChange={setAfter} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      <Button busy={busy} disabled={!dirty} onClick={save} className="h-12 md:justify-self-end md:px-10">
        <Save className="size-4" aria-hidden />Save
      </Button>
    </>
  );
}

export default function ReviewPage() {
  const profile = useAuth().profile!;
  const today = todayIn(profile.timezone);
  const [params, setParams] = useSearchParams();
  const asked = params.get('trade');
  const [trades, setTrades] = useState<Trade[]>();
  const [failed, setFailed] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const mine = () => supabase.from('trades').select('*').eq('owner_id', profile.id).is('archived_at', null);
    void Promise.all([
      mine().eq('trade_date', today).order('created_at', { ascending: false }),
      asked ? supabase.from('trades').select('*').eq('owner_id', profile.id).eq('id', asked) : Promise.resolve({ data: [], error: null }),
    ]).then(([day, one]) => {
      setFailed(Boolean(day.error));
      const list = (day.data ?? []) as Trade[];
      const extra = ((one.data ?? []) as Trade[]).filter((t) => !list.some((x) => x.id === t.id));
      setTrades([...extra, ...list]);
    });
    // The list is fetched once; picking another trade must not reload it.
  }, [profile.id, today]);

  const current = trades?.find((t) => t.id === asked) ?? trades?.[0];

  function pick(id: string) {
    if (id === current?.id || (dirty && !window.confirm('Leave without saving?'))) return;
    setDirty(false);
    setParams({ trade: id }, { replace: true });
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:max-w-4xl">
      <PageHeader title="Today's trade" />
      {failed ? <ErrorNote>Could not load your trades.</ErrorNote> : !trades ? <Spinner /> : !current ? (
        <Card>
          <div className="grid justify-items-center gap-3 py-6 text-center">
            <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-info/15 text-info"><Eye className="size-7" /></span>
            <p className="text-sm text-muted">No trade today yet.</p>
            <Link to="/journal/new" className="inline-flex h-11 items-center gap-2 rounded-md bg-accent-btn px-4 text-sm font-medium text-on-accent">
              <Plus className="size-4" aria-hidden />Add trade
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Trades">
            {trades.map((t) => (
              <button key={t.id} type="button" aria-pressed={t.id === current.id} onClick={() => pick(t.id)}
                className={`shrink-0 rounded-xl border px-4 py-2 text-left text-sm ${t.id === current.id ? 'border-accent bg-accent/12' : 'border-line bg-card'}`}>
                <span className="block font-semibold">{t.instrument} <span className={t.direction === 'buy' ? 'text-success' : 'text-danger'}>{t.direction.toUpperCase()}</span></span>
                <span className="block text-xs"><span className="text-muted">{t.trade_date === today ? 'Today' : formatDate(t.trade_date)} · </span><ResultText trade={t} /></span>
              </button>
            ))}
          </div>
          <Review key={current.id} trade={current} onDirty={setDirty}
            onSaved={(next) => setTrades((old) => old?.map((t) => (t.id === next.id ? next : t)))} />
        </>
      )}
    </div>
  );
}
