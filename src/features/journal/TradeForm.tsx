import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import StrategyPicker from '../../components/StrategyPicker';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { readChart, stopReader, warmReader } from '../../lib/readChart';
import { checkTrade, pipSize, rMultiple, todayIn, type Outcome } from '../../lib/stats';
import { alignment, describe, SCENARIOS } from '../../lib/strategy';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import {
  checkImage, INSTRUMENTS, MISTAKES, removeAttachments, RESULTS, saveScreenshot, TIMEFRAMES,
  type Attachment, type Kind, type Trade,
} from './data';
import { KINDS, ScreenshotFields } from './ScreenshotFields';

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: string) => (v.trim() === '' ? null : Number(v));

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

  // The strategy pops up by itself for a new trade.
  const scenario = SCENARIOS.includes(v.setup) ? v.setup : '';
  const popup = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!trade && !popup.current?.open) popup.current?.showModal();
  }, [trade]);
  const moves = alignment(scenario, v.direction as 'buy' | 'sell');
  const strategyNotes = moves ? describe(moves) : '';

  // The result follows the prices, and can still be changed by hand.
  const firstR = useRef(suggested);
  useEffect(() => {
    if (suggested === null || suggested === firstR.current) return;
    firstR.current = suggested;
    setV((old) => ({ ...old, result: suggested > 0 ? 'win' : suggested < 0 ? 'loss' : 'breakeven' }));
  }, [suggested]);

  // As on the chart page, prices are read from the position box in a screenshot.
  const [reading, setReading] = useState('');
  const live = useRef(v);
  live.current = v;
  const latest = useRef<Partial<Record<Kind, File>>>({});
  useEffect(() => () => { stopReader(); }, []);
  useEffect(() => {
    if (!trade) void warmReader().catch(() => {});
  }, [trade]);
  useEffect(() => {
    for (const kind of KINDS) {
      const file = files[kind];
      if (file === latest.current[kind]) continue;
      latest.current[kind] = file;
      if (!file || checkImage(file)) continue;
      void fill(kind, file);
    }
  }, [files]);

  async function fill(kind: Kind, file: File) {
    setReading('Reading prices from the image…');
    try {
      const now = live.current;
      const pip = pipSize(now.instrument);
      const read = await readChart(file, pip, now.direction as 'buy' | 'sell');
      // A newer image was chosen while this one was being read.
      if (latest.current[kind] !== file) return;
      if (!read) return setReading('Could not read the prices. Show the red stop loss label in the picture, or type them.');
      if (kind === 'before') {
        // A saved trade keeps its prices. On a new one the latest picture wins, as on the chart.
        if (trade) return setReading('This trade already has its prices, so they were not changed.');
        setV((old) => ({
          ...old, direction: read.direction, entry: read.entry.toFixed(5), stop: read.stop.toFixed(5),
          target: read.target?.toFixed(5) ?? '', trade_date: read.date || old.trade_date,
        }));
        const dated = read.date ? ` Date: ${formatDate(read.date)}.` : ' No date was found in the picture, so check the date.';
        return setReading(read.target === null
          ? `Only the stop label could be read. Check BUY or SELL and the entry price.${dated}`
          : `Filled the prices. Please check them.${dated}`);
      }
      const exit = read.exit?.toFixed(5);
      if (!exit) return setReading('No exit price found in the after image. Type it instead.');
      setV((old) => (old.exit || (old.entry && Math.abs(Number(old.entry) - read.entry) > pip) ? old : { ...old, exit }));
      setReading('Exit price read from the after image. Please check it.');
    } catch {
      if (latest.current[kind] === file) setReading('Could not read the image. Type the prices instead.');
    }
  }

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
      strategy: v.strategy.trim() || (scenario || strategyNotes ? 'Law & Order' : null),
      setup: v.setup.trim() || null,
      result: v.result,
      r_multiple: r,
      rule_adherence: v.rules === '' ? null : v.rules === 'yes',
      mistake_categories: mistakes,
      // Lines already saved in the notes are not added twice.
      notes: [...strategyNotes.split('\n').filter((line) => line && !v.notes.includes(line)), v.notes.trim()]
        .filter(Boolean).join('\n').slice(0, 5000) || null,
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
      <dialog ref={popup} aria-label="Your strategy"
        className="m-auto max-h-[85dvh] w-[min(28rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-card p-4 text-text shadow-xl backdrop:bg-black/50">
        <div className="grid gap-3">
          <h2 className="text-base font-semibold">Your strategy</h2>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Direction">
            {(['buy', 'sell'] as const).map((d) => (
              <button key={d} type="button" aria-pressed={v.direction === d} onClick={() => setV((old) => ({ ...old, direction: d }))}
                className={`h-11 rounded-lg border text-sm font-bold uppercase ${v.direction !== d ? 'border-line text-muted' : d === 'buy' ? 'border-success bg-success/15 text-success' : 'border-danger bg-danger/15 text-danger'}`}>
                {d}
              </button>
            ))}
          </div>
          <StrategyPicker direction={v.direction as 'buy' | 'sell'} scenario={scenario}
            onScenario={(setup) => setV((old) => ({ ...old, setup }))} />
          <div className="sticky -bottom-4 grid grid-cols-2 gap-2 bg-card pt-2 pb-4">
            <Button variant="secondary" onClick={() => popup.current?.close()}>Skip</Button>
            <Button onClick={() => popup.current?.close()}>Done</Button>
          </div>
        </div>
      </dialog>

      <ScreenshotFields has={(kind) => existing.some((a) => a.kind === kind)} files={files} setFiles={setFiles}
        removed={removed} setRemoved={setRemoved} setError={setError} />
      <p role="status" className={`text-sm ${reading ? 'font-medium text-accent' : 'text-muted'}`}>
        {reading || 'Tip: a screenshot showing the position box fills the prices for you.'}
      </p>

      <Card title="Strategy">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 text-sm whitespace-pre-line text-muted">
            {[scenario, strategyNotes].filter(Boolean).join('\n') || 'No scenario chosen yet.'}
          </p>
          <Button variant="secondary" onClick={() => popup.current?.showModal()}>Choose scenario</Button>
        </div>
      </Card>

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
