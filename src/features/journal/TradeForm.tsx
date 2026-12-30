import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { checkTrade, rMultiple, todayIn, type Outcome } from '../../lib/stats';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import {
  checkImage, INSTRUMENTS, MISTAKES, removeAttachments, RESULTS, saveScreenshot, TIMEFRAMES,
  type Attachment, type Kind, type Trade,
} from './data';

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: string) => (v.trim() === '' ? null : Number(v));
const KINDS: Kind[] = ['before', 'after'];

function Editor({ trade, existing }: { trade: Trade | null; existing: Attachment[] }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [v, setV] = useState({
    trade_date: trade?.trade_date ?? todayIn(profile.timezone),
    instrument: trade?.instrument ?? 'EURUSD',
    direction: trade?.direction ?? 'buy',
    timeframe: trade?.timeframe ?? '15M',
    entry: text(trade?.entry_price),
    stop: text(trade?.stop_loss),
    target: text(trade?.take_profit),
    exit: text(trade?.exit_price),
    strategy: text(trade?.strategy),
    setup: text(trade?.setup),
    result: (trade?.result ?? 'open') as Outcome,
    r: text(trade?.r_multiple),
    rules: trade?.rule_adherence == null ? '' : trade.rule_adherence ? 'yes' : 'no',
    notes: text(trade?.notes),
  });
  const [mistakes, setMistakes] = useState<string[]>(trade?.mistake_categories ?? []);
  const [files, setFiles] = useState<Partial<Record<Kind, File>>>({});
  const [removed, setRemoved] = useState<Kind[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Set once a new record exists, so a retry after a failed upload does not duplicate it.
  const [savedId, setSavedId] = useState(trade?.id);

  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: { target: { value: string } }) => setV((old) => ({ ...old, [name]: e.target.value })),
  });
  const priceProps = { type: 'number', step: '0.00001', min: '0.00001', max: '9999999', inputMode: 'decimal' as const };
  const suggested = v.entry && v.stop && v.exit ? rMultiple(Number(v.entry), Number(v.stop), Number(v.exit)) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = num(v.r) ?? (v.result === 'open' ? null : suggested);
    const problem = checkTrade({
      direction: v.direction as 'buy' | 'sell', entry: Number(v.entry), stop: num(v.stop), target: num(v.target), result: v.result, r,
    }) || Object.values(files).map(checkImage).find(Boolean);
    if (problem) return setError(problem);

    setBusy(true);
    setError('');
    const row = {
      trade_date: v.trade_date,
      instrument: v.instrument,
      direction: v.direction,
      timeframe: v.timeframe,
      entry_price: Number(v.entry),
      stop_loss: num(v.stop),
      take_profit: num(v.target),
      exit_price: num(v.exit),
      strategy: v.strategy.trim() || null,
      setup: v.setup.trim() || null,
      result: v.result,
      r_multiple: r,
      rule_adherence: v.rules === '' ? null : v.rules === 'yes',
      mistake_categories: mistakes,
      notes: v.notes.trim() || null,
    };
    const saved = savedId
      ? await supabase.from('trades').update(row).eq('id', savedId).select('id').single()
      : await supabase.from('trades').insert(row).select('id').single();
    if (saved.error) {
      setBusy(false);
      return setError(saved.error.message);
    }
    const id = saved.data.id as string;
    setSavedId(id);
    try {
      for (const kind of KINDS) {
        const file = files[kind];
        if (file) await saveScreenshot(profile.id, id, kind, file);
        else if (removed.includes(kind)) await removeAttachments(existing.filter((a) => a.kind === kind));
      }
    } catch {
      setBusy(false);
      return setError('The record was saved, but a screenshot did not upload. Press Save to try again.');
    }
    toast('Record saved');
    navigate(`/journal/${id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card title="Trade">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Date" type="date" required {...bind('trade_date')} />
          <Select label="Instrument" {...bind('instrument')}>{INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}</Select>
          <Select label="Direction" {...bind('direction')}><option value="buy">Buy</option><option value="sell">Sell</option></Select>
          <Select label="Timeframe" {...bind('timeframe')}>{TIMEFRAMES.map((i) => <option key={i}>{i}</option>)}</Select>
          <Input label="Entry price" required {...priceProps} {...bind('entry')} />
          <Input label="Initial stop loss" {...priceProps} {...bind('stop')} />
          <Input label="Take profit" {...priceProps} {...bind('target')} />
          <Input label="Exit price" {...priceProps} {...bind('exit')} />
          <Input label="Strategy" maxLength={120} {...bind('strategy')} />
          <Input label="Setup" maxLength={120} {...bind('setup')} />
          <Select label="Result" {...bind('result')}>
            {Object.entries(RESULTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Input label="R multiple" type="number" step="0.01" min="-1000" max="1000" {...bind('r')}
            hint={v.r === '' && suggested !== null && v.result !== 'open' ? `Leave empty to use ${suggested}` : 'Calculated from entry, stop and exit'} />
        </div>
      </Card>

      <Card title="Review">
        <div className="grid gap-4">
          <div className="sm:max-w-xs">
            <Select label="Did you follow your rules?" {...bind('rules')}>
              <option value="">Not recorded</option><option value="yes">Yes</option><option value="no">No</option>
            </Select>
          </div>
          <fieldset>
            <legend className="mb-1 text-sm font-medium">Mistakes (optional)</legend>
            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-4">
              {MISTAKES.map((m) => (
                <label key={m} className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                  <input type="checkbox" className="size-4" checked={mistakes.includes(m)}
                    onChange={(e) => setMistakes(e.target.checked ? [...mistakes, m] : mistakes.filter((x) => x !== m))} />
                  {m}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-1.5 text-sm font-medium">
            Notes
            <textarea rows={5} maxLength={5000} {...bind('notes')} className="w-full rounded-md border border-line bg-bg-2 p-3 text-base font-normal md:text-sm" />
          </label>
        </div>
      </Card>

      <Card title="Screenshots">
        <div className="grid gap-4 md:grid-cols-2">
          {KINDS.map((kind) => {
            const has = existing.some((a) => a.kind === kind);
            return (
              <div key={kind} className="grid content-start gap-1.5">
                <label className="grid gap-1.5 text-sm font-medium">
                  {kind === 'before' ? 'Before screenshot' : 'After screenshot'}
                  <input type="file" accept="image/png,image/jpeg,image/webp"
                    className="min-h-11 w-full text-sm font-normal text-muted file:mr-3 file:h-11 file:rounded-md file:border file:border-line file:bg-bg-2 file:px-3 file:text-text md:file:h-9"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      const problem = file ? checkImage(file) : '';
                      setError(problem);
                      if (problem) e.target.value = '';
                      setFiles((old) => ({ ...old, [kind]: problem ? undefined : file }));
                    }} />
                </label>
                <p className="text-xs text-muted">PNG, JPEG or WebP, up to 5 MB.{has && ' Choosing a file replaces the current one.'}</p>
                {has && !files[kind] && (
                  <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
                    <input type="checkbox" className="size-4" checked={removed.includes(kind)}
                      onChange={(e) => setRemoved(e.target.checked ? [...removed, kind] : removed.filter((k) => k !== kind))} />
                    Remove current {kind} screenshot
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        <Link to={savedId ? `/journal/${savedId}` : '/journal'} className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm font-medium md:h-9">Cancel</Link>
        <Button type="submit" busy={busy}>Save record</Button>
      </div>
    </form>
  );
}

export default function TradeFormPage() {
  const { id } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ trade: Trade | null; existing: Attachment[] } | undefined>(
    id ? undefined : { trade: null, existing: [] },
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    void Promise.all([
      supabase.from('trades').select('*').eq('id', id).eq('owner_id', profile.id).maybeSingle(),
      supabase.from('trade_attachments').select('*').eq('trade_id', id).eq('owner_id', profile.id),
    ]).then(([t, a]) => {
      if (t.error || a.error || !t.data) return setError('Record not found.');
      setData({ trade: t.data as Trade, existing: a.data as Attachment[] });
    });
  }, [id, profile.id]);

  return (
    <>
      <PageHeader title={id ? 'Edit record' : 'Add record'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
