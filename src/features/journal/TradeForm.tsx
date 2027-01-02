import { ChevronDown, Trophy, Wallet } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import StrategyPicker from '../../components/StrategyPicker';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { readChart, stopReader, warmReader } from '../../lib/readChart';
import { checkTrade, pipSize, rMultiple, todayIn, type Outcome } from '../../lib/stats';
import { alignment, describe, SCENARIOS } from '../../lib/strategy';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import {
  checkImage, INSTRUMENTS, MISTAKES, removeAttachments, saveScreenshot, TIMEFRAMES,
  type Attachment, type Kind, type Trade,
} from './data';
import { JournalShots, type Shots } from './JournalShots';

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: string) => (v.trim() === '' ? null : Number(v));

/** One-tap choice between a few values, easier on a phone than a drop-down. */
function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: [string, string, string][]; onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div role="group" aria-label={label} className="grid gap-1 rounded-xl bg-bg p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([key, text, on]) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
            className={`h-11 rounded-lg border px-1 text-sm font-semibold md:h-9 ${value === key ? on : 'border-transparent text-muted hover:text-text'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

const GOOD = 'border-success bg-success/15 text-success';
const BAD = 'border-danger bg-danger/15 text-danger';
const PLAIN = 'border-line bg-card';
const CHOICE = 'flex min-h-16 w-full items-center gap-3 rounded-xl border border-line p-3 text-left text-sm hover:border-accent';

function Editor({ trade, existing }: { trade: Trade | null; existing: Attachment[] }) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  // 'default' means this page was opened directly, so there is nowhere to go back to.
  const opened = useLocation().key === 'default';
  const cancel = () => (opened ? navigate('/journal', { replace: true }) : navigate(-1));
  const toast = useToast();
  // Where the record goes: the trader's own account, or one of the live prop firm accounts.
  const from = useSearchParams()[0].get('account');
  const [accounts, setAccounts] = useState<{ id: string; name: string }[]>([]);
  const [loaded, setLoaded] = useState(false);
  // A new record asks first, unless it was started from an account's own page.
  const [asking, setAsking] = useState(!trade && !from);
  const chooser = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (asking && !chooser.current?.open) chooser.current?.showModal();
  }, [asking]);
  const choose = (id: string) => { setAccount(id); setAsking(false); };
  const [account, setAccount] = useState(trade ? trade.account_id ?? '' : from ?? '');
  const [profit, setProfit] = useState(text(trade?.profit));
  useEffect(() => {
    void supabase.from('trading_accounts').select('id, name').eq('owner_id', profile.id).order('created_at')
      .then(({ data }) => { setAccounts(data ?? []); setLoaded(true); });
  }, [profile.id]);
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
  const [shots, setShots] = useState<Shots>({ before: [], after: [] });
  // Saved pictures to delete, by id.
  const [removed, setRemoved] = useState<string[]>([]);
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
    if (!trade && !asking && !popup.current?.open) popup.current?.showModal();
  }, [trade, asking]);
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
  // The pictures on the form now, to notice which ones are new and which were removed.
  const latest = useRef<Shots>({ before: [], after: [] });
  useEffect(() => () => {
    // Nothing more is read once the form is left.
    latest.current = { before: [], after: [] };
    void stopReader();
  }, []);
  useEffect(() => {
    if (!trade) void warmReader().catch(() => {});
  }, [trade]);
  useEffect(() => {
    const old = latest.current;
    latest.current = shots;
    for (const kind of ['before', 'after'] as const) {
      const added = shots[kind].filter((f) => !old[kind].includes(f));
      if (added.length) void fill(kind, added);
    }
  }, [shots]);

  /** Reads the new pictures in turn until one shows a position box. */
  async function fill(kind: Kind, added: File[]) {
    setReading('Reading prices from the image…');
    for (const file of added) {
      if (!latest.current[kind].includes(file)) continue;
      try {
        const now = live.current;
        const pip = pipSize(now.instrument);
        const read = await readChart(file, pip, now.direction as 'buy' | 'sell');
        // Removed or replaced while it was being read.
        if (!latest.current[kind].includes(file)) continue;
        if (!read) { setReading('No price labels found in this picture. You can type the prices, or save without them.'); continue; }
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
        return setReading('Exit price read from the after image. Please check it.');
      } catch {
        if (latest.current[kind].includes(file)) setReading('Could not read the image. Type the prices instead.');
      }
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = num(v.r) ?? (v.result === 'open' ? null : suggested);
    const problem = checkTrade({
      direction: v.direction as 'buy' | 'sell', entry: num(v.entry), stop: num(v.stop), target: num(v.target), result: v.result, r,
    }) || [...shots.before, ...shots.after].map(checkImage).find(Boolean);
    if (problem) return setError(problem);

    setBusy(true);
    setError('');
    // The result gives the sign, because phone number keyboards often have no minus key.
    const money = !account || v.result === 'open' || profit.trim() === '' ? null
      : v.result === 'win' ? Math.abs(Number(profit)) : v.result === 'loss' ? -Math.abs(Number(profit)) : Number(profit);
    const row = {
      // Only sent when used, so the journal still saves before the live account update is run.
      ...(account || trade?.account_id ? { account_id: account || null, profit: money } : {}),
      trade_date: v.trade_date || todayIn(profile.timezone),
      instrument: v.instrument,
      direction: v.direction,
      timeframe: v.timeframe,
      entry_price: num(v.entry),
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
      // 23502: the database still requires an entry price.
      return setError(saved.error.code === '23502'
        ? 'The database still needs an entry price. Add one, or ask the administrator to run the latest database update.'
        : saved.error.message);
    }
    const id = saved.data.id as string;
    setSavedId(id);
    try {
      await removeAttachments(existing.filter((a) => removed.includes(a.id)));
      for (const kind of ['before', 'after'] as const) {
        for (const file of shots[kind]) {
          await saveScreenshot(profile.id, id, kind, file);
          // Dropped once uploaded, so that pressing Save again does not add it twice.
          setShots((old) => ({ ...old, [kind]: old[kind].filter((f) => f !== file) }));
        }
      }
    } catch {
      setBusy(false);
      return setError('The record was saved, but a screenshot did not upload. Press Save to try again.');
    }
    toast('Record saved');
    navigate(account && !trade ? `/live?account=${account}` : `/journal/${id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:max-w-4xl">
      {asking && (
        <dialog ref={chooser} aria-label="Choose account" onCancel={(e) => { e.preventDefault(); cancel(); }}
          className="m-auto max-h-[85dvh] w-[min(24rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-card p-4 text-text shadow-xl backdrop:bg-black/50">
          <div className="grid gap-2">
            <h2 className="mb-1 text-base font-semibold">Which account?</h2>
            <button type="button" onClick={() => choose('')} className={CHOICE}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-info/15 text-info"><Wallet className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Trading account</span>
                <span className="block text-xs text-muted">My own money</span>
              </span>
            </button>
            {!loaded ? <Spinner /> : accounts.map((a) => (
              <button key={a.id} type="button" onClick={() => choose(a.id)} className={CHOICE}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warn/15 text-warn"><Trophy className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{a.name}</span>
                  <span className="block text-xs text-muted">Live prop firm</span>
                </span>
              </button>
            ))}
            {loaded && !accounts.length && (
              <Link to="/live" className={CHOICE}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warn/15 text-warn"><Trophy className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">Live prop firm</span>
                  <span className="block text-xs text-muted">Add your account first</span>
                </span>
              </Link>
            )}
            <button type="button" onClick={cancel}
              className="mt-1 h-11 rounded-md border border-line text-sm font-medium hover:bg-bg-2">Cancel</button>
          </div>
        </dialog>
      )}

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

      {accounts.length > 0 && (
        <Card>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Account" value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Trading account</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            {account && v.result !== 'open' && (
              <Input label={v.result === 'loss' ? 'Loss ($)' : v.result === 'win' ? 'Profit ($)' : 'Profit or loss ($)'}
                type="number" step="0.01" inputMode="decimal" value={profit} onChange={(e) => setProfit(e.target.value)} />
            )}
          </div>
        </Card>
      )}

      <JournalShots existing={existing} shots={shots} setShots={setShots}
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
        <div className="grid gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Choice label="Direction" value={v.direction} options={[['buy', 'Buy', GOOD], ['sell', 'Sell', BAD]]}
              onChange={(direction) => setV((old) => ({ ...old, direction: direction as 'buy' | 'sell' }))} />
            <Choice label="Result" value={v.result} onChange={(result) => setV((old) => ({ ...old, result: result as Outcome }))}
              options={[['open', 'Open', PLAIN], ['win', 'Win', GOOD], ['loss', 'Loss', BAD], ['breakeven', 'Even', PLAIN]]} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <div className="col-span-2 md:col-span-1"><Input label="Date" type="date" {...bind('trade_date')} /></div>
            <Select label="Instrument" {...bind('instrument')}>{INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}</Select>
            <Select label="Timeframe" {...bind('timeframe')}>{TIMEFRAMES.map((i) => <option key={i}>{i}</option>)}</Select>
          </div>
        </div>
      </Card>

      <Card title="Prices (optional)">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Input label="Entry price" {...priceProps} {...bind('entry')} />
          <Input label="Stop loss" {...priceProps} {...bind('stop')} />
          <Input label="Take profit" {...priceProps} {...bind('target')} />
          <Input label="Exit price" {...priceProps} {...bind('exit')} />
        </div>
        {suggested !== null && v.result !== 'open' && v.r === '' && (
          <p className="mt-3 text-sm text-muted">R multiple from these prices: <span className="font-semibold text-text">{suggested}</span></p>
        )}
      </Card>

      <details open={Boolean(trade)} className="group rounded-xl border border-line bg-card shadow-card">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block text-sm font-semibold">More details (optional)</span>
            <span className="block text-xs text-muted">Rules, mistakes, notes and more</span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-muted group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-4 border-t border-line p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Strategy" maxLength={120} {...bind('strategy')} />
            <Input label="Setup" maxLength={120} {...bind('setup')} />
            <Input label="R multiple" type="number" step="0.01" min="-1000" max="1000" {...bind('r')} hint="Leave empty to calculate it" />
          </div>
          <Choice label="Did you follow your rules?" value={v.rules} options={[['', 'Skip', PLAIN], ['yes', 'Yes', GOOD], ['no', 'No', BAD]]}
            onChange={(rules) => setV((old) => ({ ...old, rules }))} />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Mistakes</legend>
            <div className="flex flex-wrap gap-2">
              {MISTAKES.map((m) => (
                <button key={m} type="button" aria-pressed={mistakes.includes(m)}
                  onClick={() => setMistakes(mistakes.includes(m) ? mistakes.filter((x) => x !== m) : [...mistakes, m])}
                  className={`min-h-11 rounded-full border px-3 text-sm md:min-h-8 ${mistakes.includes(m) ? 'border-warn bg-warn/15 font-semibold' : 'border-line text-muted'}`}>
                  {m}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-1.5 text-sm font-medium">
            Notes
            <textarea rows={5} maxLength={5000} {...bind('notes')} className="w-full rounded-md border border-line bg-bg-2 p-3 text-base font-normal md:text-sm" />
          </label>
        </div>
      </details>

      <ErrorNote>{error}</ErrorNote>
      <div className="grid grid-cols-[auto_1fr] gap-2 sm:flex sm:justify-end">
        <Link to={savedId ? `/journal/${savedId}` : '/journal'} className="inline-flex h-11 items-center rounded-md border border-line bg-card px-4 text-sm font-medium md:h-9">Cancel</Link>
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
