import { Camera, ClipboardPaste, ImagePlus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, ErrorNote, Input, Spinner, useToast } from '../components/ui';
import { checkTrade, pipSize, rMultiple, todayIn } from '../lib/stats';
import StrategyPicker from '../components/StrategyPicker';
import { alignment, describe } from '../lib/strategy';
import { canCapture, captureElement, stopCapture } from '../lib/capture';
import { readChart } from '../lib/readChart';
import { formatDate, supabase } from '../lib/supabase';
import { useAuth } from './auth';
import { analyse, fetchRows, setScreenshot, type Analysis, type HistoryTrade, type Project, type Row } from './backtest/data';
import { checkImage, type Kind } from './journal/data';

type Data = { project: Project; analysis: Analysis; recent: HistoryTrade[]; rows: Row[] };
type Images = Partial<Record<Kind, File>>;

const small = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-line px-2 text-xs font-medium hover:border-accent';
const main = 'flex h-12 items-center justify-center gap-2 rounded-lg bg-accent-btn px-3 text-sm font-medium text-on-accent';

function usePaste(onPick: (file: File) => void) {
  const toast = useToast();
  return async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) return onPick(new File([await item.getType(type)], 'pasted', { type }));
      }
      toast('No image copied yet');
    } catch {
      toast('Could not paste. Use Choose file.');
    }
  };
}

function FileButton({ label, className, onPick }: { label: string; className: string; onPick: (file: File) => void }) {
  return (
    <label className={`${className} cursor-pointer focus-within:ring-2 focus-within:ring-accent`}>
      <ImagePlus className="size-4" aria-hidden /> Choose file
      <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={`Choose ${label}`}
        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) onPick(file); }} />
    </label>
  );
}

/** Takes a picture of the chart to read prices and date from. */
function Reader({ label, onRead }: { label: string; onRead: (file: File) => void }) {
  const toast = useToast();
  const paste = usePaste(onRead);

  async function capture() {
    const chart = document.querySelector('iframe[title="Global Charts View"]');
    if (!chart) return;
    // The panel lies over the chart, so it is hidden while the picture is taken.
    const overlays = [...document.querySelectorAll<HTMLElement>('[data-hide-on-capture]')];
    overlays.forEach((el) => { el.style.visibility = 'hidden'; });
    try {
      onRead(await captureElement(chart));
    } catch {
      toast('Capture was cancelled. Click again and choose this tab.');
    } finally {
      // One picture only: sharing ends at once.
      stopCapture();
      overlays.forEach((el) => { el.style.visibility = ''; });
    }
  }

  return (
    <div className="grid grid-cols-[1fr_auto] gap-2">
      <button type="button" onClick={paste} aria-label={`Paste ${label} to read`} className={main}>
        <ClipboardPaste className="size-5" aria-hidden /> Paste screenshot
      </button>
      <FileButton label={`${label} to read`} className={`${small} h-12`} onPick={onRead} />
      {canCapture() && (
        <button type="button" onClick={capture} aria-label={`Capture ${label} to read`} className={`col-span-2 ${small}`}>
          <Camera className="size-4" aria-hidden /> Capture chart
        </button>
      )}
    </div>
  );
}

/** A captured picture that will be saved with the trade. */
function Picture({ label, file, onRemove }: { label: string; file: File; onRemove: () => void }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  return (
    <figure className="relative min-w-0">
      {url && <img src={url} alt={label} className="h-20 w-full rounded-lg border border-line object-cover" />}
      <figcaption className="text-xs text-muted">{label}</figcaption>
      <button type="button" onClick={onRemove} aria-label={`Remove ${label}`}
        className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-md border border-line bg-card">
        <X className="size-4" aria-hidden />
      </button>
    </figure>
  );
}

const blank = { entry: '', stop: '', exit: '', target: '', setup: '' };

function QuickTrade({ project, lastDate, onSaved }: { project: Project; lastDate?: string; onSaved: () => void }) {
  const { id: owner, timezone } = useAuth().profile!;
  const today = todayIn(timezone);
  const toast = useToast();
  const inProject = (date: string) => date >= project.start_date && date <= project.end_date;
  // Backtesting carries on from the last trade saved, unless the entry image shows another date.
  const startDate = [lastDate, today].find((date) => date && inProject(date)) ?? project.start_date;
  const [v, setV] = useState({ ...blank, direction: 'buy' as 'buy' | 'sell', date: startDate });
  const [images, setImages] = useState<Images>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Kept after a failed upload, so pressing Save again does not create a second record.
  const [pending, setPending] = useState<HistoryTrade>();

  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: { target: { value: string } }) => setV((old) => ({ ...old, [name]: e.target.value })),
  });
  const price = { type: 'number', step: '0.00001', min: '0.00001', max: '9999999', inputMode: 'decimal' as const, required: true };

  // What happened when the prices were read from the entry image.
  const [reading, setReading] = useState('');
  const latest = useRef<File>(undefined);
  const side = useRef(v.direction);
  side.current = v.direction;
  // Set when the entry was worked out from the stop label, so BUY or SELL can move it to the other side.
  const fromStop = useRef<{ entry: string; stop: string }>(undefined);

  function choose(direction: typeof v.direction) {
    const read = fromStop.current;
    if (!read || direction === v.direction || v.entry !== read.entry || v.stop !== read.stop) {
      return setV((old) => ({ ...old, direction }));
    }
    const entry = (2 * Number(read.stop) - Number(read.entry)).toFixed(5);
    fromStop.current = { ...read, entry };
    setV((old) => ({ ...old, direction, entry }));
  }

  const close = (exit: string) => setV((old) => ({ ...old, exit }));

  function pick(kind: Kind, file?: File) {
    const problem = file ? checkImage(file) : '';
    setError(problem);
    if (problem) return;
    setImages((old) => ({ ...old, [kind]: file }));
  }

  // A picture taken for the prices is also the trade's picture: the entry one before, the exit one after.
  function read(kind: Kind, file: File) {
    const problem = checkImage(file);
    setError(problem);
    if (problem) return;
    setImages((old) => ({ ...old, [kind]: file }));
    void (kind === 'before' ? fill(file) : fillExit(file));
  }

  async function fill(file: File) {
    latest.current = file;
    fromStop.current = undefined;
    setReading('Reading prices from the image…');
    try {
      const trade = await readChart(file, pipSize(project.instrument), side.current);
      // A newer image was chosen while this one was being read.
      if (latest.current !== file) return;
      if (!trade) return setReading('Could not read the prices. Show the red stop loss label in the picture, or type them.');
      setV((old) => ({
        ...old, direction: trade.direction, entry: trade.entry.toFixed(5), stop: trade.stop.toFixed(5),
        target: trade.target?.toFixed(5) ?? '', date: inProject(trade.date) ? trade.date : old.date,
      }));
      const dated = inProject(trade.date) ? ` Date: ${formatDate(trade.date)}.`
        : trade.date ? ` The date in the picture (${formatDate(trade.date)}) is outside this project.` : ' No date in the picture, so check it.';
      if (trade.target === null) {
        fromStop.current = { entry: trade.entry.toFixed(5), stop: trade.stop.toFixed(5) };
        return setReading(`Filled entry and stop loss for a ${trade.direction}. Check that BUY or SELL is right.${dated}`);
      }
      setReading(`Filled ${trade.direction}, entry, stop loss and take profit. Please check them.${dated}`);
    } catch {
      if (latest.current === file) setReading('Could not read the image. Type the prices instead.');
    }
  }

  const [exitReading, setExitReading] = useState('');
  async function fillExit(file: File) {
    setExitReading('Reading the exit price…');
    try {
      const trade = await readChart(file, pipSize(project.instrument), side.current);
      const exit = trade?.exit;
      if (!trade || !exit) return setExitReading('No exit price found. Tap a button above or type it.');
      // Only for the same position.
      if (v.entry && Math.abs(Number(v.entry) - trade.entry) > pipSize(project.instrument)) {
        return setExitReading('That picture shows a different position, so the exit was not changed.');
      }
      close(exit.toFixed(5));
      setExitReading('Exit price filled. Please check it.');
    } catch {
      setExitReading('Could not read the picture. Type the price instead.');
    }
  }

  // Ctrl+V adds a journal picture: before first, then after. Reading has its own Paste button.
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      pick(images.before ? 'after' : 'before', file);
    }
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  });

  const r = v.entry && v.stop && v.exit ? rMultiple(Number(v.entry), Number(v.stop), Number(v.exit)) : null;
  const pips = v.entry && v.exit
    ? Math.round(((Number(v.exit) - Number(v.entry)) * (v.direction === 'buy' ? 1 : -1) / pipSize(project.instrument)) * 10) / 10
    : null;
  const result = r === null ? null : r > 0 ? 'win' : r < 0 ? 'loss' : 'breakeven';
  const moves = alignment(v.setup, v.direction);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const target = v.target ? Number(v.target) : null;
    const problem = (v.date < project.start_date || v.date > project.end_date
      ? `The date must be between ${formatDate(project.start_date)} and ${formatDate(project.end_date)}.` : '')
      || (result === null ? 'The stop loss cannot equal the entry price.' : '')
      || checkTrade({ direction: v.direction, entry: Number(v.entry), stop: Number(v.stop), target, result: result!, r });
    if (problem) return setError(problem);

    setBusy(true);
    setError('');
    const row = {
      project_id: project.id,
      instrument: project.instrument,
      historical_date: v.date,
      timeframe: '15M',
      direction: v.direction,
      setup: v.setup.trim() || null,
      entry_price: Number(v.entry),
      stop_loss: Number(v.stop),
      take_profit: target,
      exit_price: Number(v.exit),
      result: result!,
      r_multiple: r,
      comments: moves ? describe(moves) : null,
    };
    const response = pending
      ? await supabase.from('backtest_trades').update(row).eq('id', pending.id).select().single()
      : await supabase.from('backtest_trades').insert(row).select().single();
    if (response.error) {
      setBusy(false);
      return setError(response.error.message);
    }
    const record = response.data as HistoryTrade;
    setPending(record);
    try {
      for (const kind of ['before', 'after'] as const) {
        const file = images[kind];
        if (!file) continue;
        await setScreenshot(record, owner, kind, file);
        setImages((old) => ({ ...old, [kind]: undefined }));
      }
    } catch {
      const fresh = await supabase.from('backtest_trades').select('*').eq('id', record.id).single();
      if (fresh.data) setPending(fresh.data as HistoryTrade);
      setBusy(false);
      onSaved();
      return setError('The trade was saved, but an image did not upload. Press Save to try again.');
    }
    setPending(undefined);
    setImages({});
    setReading('');
    setExitReading('');
    // Keep the date for the next trade.
    setV((old) => ({ ...old, ...blank }));
    setBusy(false);
    toast('Trade saved');
    onSaved();
  }

  const step = 'text-xs font-semibold tracking-wide text-muted uppercase';
  return (
    <form onSubmit={submit} className="grid gap-3">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Direction">
        {(['buy', 'sell'] as const).map((d) => (
          <button key={d} type="button" aria-pressed={v.direction === d} onClick={() => choose(d)}
            className={`h-11 rounded-lg border text-sm font-bold uppercase ${v.direction !== d ? 'border-line text-muted' : d === 'buy' ? 'border-success bg-success/15 text-success' : 'border-danger bg-danger/15 text-danger'}`}>
            {d}
          </button>
        ))}
      </div>

      <p className={step}>1. Entry</p>
      <Reader label="entry" onRead={(f) => read('before', f)} />
      {reading && <p role="status" className="text-xs font-medium text-accent">{reading}</p>}
      <div className="grid grid-cols-3 gap-2">
        <Input label="Entry" {...price} {...bind('entry')} />
        <Input label="Stop loss" {...price} {...bind('stop')} />
        <Input label="Take profit" {...price} required={false} {...bind('target')} />
      </div>

      <p className={step}>2. Strategy</p>
      <StrategyPicker direction={v.direction} scenario={v.setup} onScenario={(setup) => setV((old) => ({ ...old, setup }))} />

      <p className={step}>3. Exit</p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled={!v.target} onClick={() => close(v.target)}>Hit take profit</Button>
        <Button variant="secondary" disabled={!v.stop} onClick={() => close(v.stop)}>Hit stop loss</Button>
      </div>
      <Reader label="exit" onRead={(f) => read('after', f)} />
      {exitReading && <p role="status" className="text-xs font-medium text-accent">{exitReading}</p>}
      <Input label="Exit price" {...price} {...bind('exit')} />

      {result && (
        <p className={`rounded-lg p-3 text-center text-lg font-bold ${result === 'win' ? 'bg-success/15 text-success' : result === 'loss' ? 'bg-danger/15 text-danger' : 'bg-muted/15'}`} aria-live="polite">
          {result === 'win' ? 'Win' : result === 'loss' ? 'Loss' : 'Break-even'} {r}R · {pips} pips
        </p>
      )}

      {(images.before || images.after) && (
        <div className="grid grid-cols-2 gap-2">
          {images.before && <Picture label="Before picture" file={images.before} onRemove={() => pick('before')} />}
          {images.after && <Picture label="After picture" file={images.after} onRemove={() => pick('after')} />}
        </div>
      )}

      <Input label="Trade date on chart" type="date" required min={project.start_date} max={project.end_date} {...bind('date')} />

      <div className="sticky -bottom-3 grid gap-2 bg-card pt-1 pb-3">
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" busy={busy}>Save trade</Button>
      </div>
    </form>
  );
}

/** Loads one project with its results and latest records, and reloads after a save. */
export function useJournal(projectId?: string) {
  const owner = useAuth().profile!.id;
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async (isStale: () => boolean = () => false) => {
    if (!projectId) return;
    try {
      const [project, rows, recent] = await Promise.all([
        supabase.from('backtest_projects').select('*').eq('id', projectId).eq('owner_id', owner).single(),
        fetchRows(owner, projectId),
        supabase.from('backtest_trades').select('*').eq('project_id', projectId).eq('owner_id', owner)
          .order('created_at', { ascending: false }).limit(5),
      ]);
      if (project.error || recent.error) throw project.error ?? recent.error;
      if (isStale()) return;
      setFailed(false);
      setData({ project: project.data as Project, analysis: analyse(rows), recent: recent.data as HistoryTrade[], rows });
    } catch {
      if (!isStale()) setFailed(true);
    }
  }, [projectId, owner]);

  useEffect(() => {
    let stale = false;
    void reload(() => stale);
    return () => { stale = true; };
  }, [reload]);

  // Never show one project's data while another is loading.
  return { data: data?.project.id === projectId ? data : undefined, failed, reload };
}

export function TradePanel({ journal }: { journal: ReturnType<typeof useJournal> }) {
  const { data, failed, reload } = journal;
  if (failed) return <ErrorNote>Could not load this project.</ErrorNote>;
  if (!data) return <Spinner />;
  return <QuickTrade key={data.project.id} project={data.project} lastDate={data.recent[0]?.historical_date} onSaved={() => void reload()} />;
}

export function Results({ journal: { data } }: { journal: ReturnType<typeof useJournal> }) {
  if (!data) return null;
  const { analysis: a, recent, project } = data;
  return (
    <div className="rounded-xl border border-line bg-card p-4 shadow-card">
      <p className="text-sm font-semibold">
        {a.total} trades · {a.winRate ?? '—'}{a.winRate !== null && '%'} win rate · {a.netR}R net
      </p>
      <ul className="mt-2 divide-y divide-line">
        {recent.map((t) => (
          <li key={t.id}>
            <Link to={`/backtest/${project.id}/trades/${t.id}`} target="_blank" className="flex justify-between gap-3 py-3 text-sm">
              <span>
                <span className={`font-medium uppercase ${t.direction === 'buy' ? 'text-success' : 'text-danger'}`}>{t.direction}</span>
                <span className="text-muted"> · {formatDate(t.historical_date)}</span>
              </span>
              <span className="tabular-nums">{t.r_multiple === null ? '—' : `${t.r_multiple}R`}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
