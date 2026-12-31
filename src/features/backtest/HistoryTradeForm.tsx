import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Empty, ErrorNote, Input, PageHeader, Select, Spinner, useToast } from '../../components/ui';
import { checkTrade, rMultiple } from '../../lib/stats';
import { formatDate, supabase } from '../../lib/supabase';
import { useAuth } from '../auth';
import { checkImage, TIMEFRAMES, type Kind } from '../journal/data';
import { KINDS, ScreenshotFields } from '../journal/ScreenshotFields';
import { HISTORY_RESULTS, SESSIONS, setScreenshot, type HistoryTrade, type Project } from './data';
import { plainLink } from './shared';
import TradeCalculator from './TradeCalculator';

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: string) => (v.trim() === '' ? null : Number(v));

export type Carry = Pick<HistoryTrade, 'historical_date' | 'session' | 'timeframe'>;

const NOTES = 'Reason for entry:\n\nHow the trade was managed:\n\nEmotions:\n\nMistakes:\n\nLesson:\n';

/** `onSaved` keeps the form on the current page (the chart) instead of opening the record. */
export function Editor({ project, trade, carry, onSaved }: {
  project: Project; trade: HistoryTrade | null; carry?: Carry; onSaved?: (saved: HistoryTrade) => void;
}) {
  const profile = useAuth().profile!;
  const navigate = useNavigate();
  const toast = useToast();
  const [v, setV] = useState({
    historical_date: trade?.historical_date ?? carry?.historical_date ?? project.start_date,
    session: trade?.session ?? carry?.session ?? '',
    timeframe: trade?.timeframe ?? carry?.timeframe ?? '15M',
    direction: trade?.direction ?? 'buy',
    setup: text(trade?.setup),
    entry: text(trade?.entry_price),
    stop: text(trade?.stop_loss),
    target: text(trade?.take_profit),
    exit: text(trade?.exit_price),
    result: (trade?.result ?? 'win') as keyof typeof HISTORY_RESULTS,
    r: text(trade?.r_multiple),
    rules: trade?.rule_adherence == null ? '' : trade.rule_adherence ? 'yes' : 'no',
    comments: text(trade?.comments),
  });
  const [files, setFiles] = useState<Partial<Record<Kind, File>>>({});
  const [removed, setRemoved] = useState<Kind[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Set once a new record exists, so a retry after a failed upload does not duplicate it.
  const [saved, setSaved] = useState(trade);

  const bind = (name: keyof typeof v) => ({
    name,
    value: v[name],
    onChange: (e: { target: { value: string } }) => update({ [name]: e.target.value }),
  });
  // A change to the prices also sets the matching result. It can still be changed by hand.
  function update(change: Partial<Record<keyof typeof v, string>>) {
    setV((old) => {
      const next = { ...old, ...change } as typeof old;
      if ('entry' in change || 'stop' in change || 'exit' in change) {
        const r = next.entry && next.stop && next.exit ? rMultiple(Number(next.entry), Number(next.stop), Number(next.exit)) : null;
        if (r !== null) next.result = r > 0 ? 'win' : r < 0 ? 'loss' : 'breakeven';
      }
      return next;
    });
  }
  const priceProps = { type: 'number', step: '0.00001', min: '0.00001', max: '9999999', inputMode: 'decimal' as const };
  const suggested = v.entry && v.stop && v.exit ? rMultiple(Number(v.entry), Number(v.stop), Number(v.exit)) : null;
  const back = `/backtest/${project.id}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const r = num(v.r) ?? suggested;
    const problem = (v.historical_date < project.start_date || v.historical_date > project.end_date
      ? `The date must be between ${formatDate(project.start_date)} and ${formatDate(project.end_date)}.` : '')
      || checkTrade({ direction: v.direction as 'buy' | 'sell', entry: Number(v.entry), stop: num(v.stop), target: num(v.target), result: v.result, r })
      || (r === null ? 'Enter an R multiple, or a stop loss and exit price so it can be calculated.' : '')
      || Object.values(files).map(checkImage).find(Boolean);
    if (problem) return setError(problem);

    setBusy(true);
    setError('');
    const row = {
      project_id: project.id,
      instrument: project.instrument,
      historical_date: v.historical_date,
      session: v.session || null,
      timeframe: v.timeframe,
      direction: v.direction,
      setup: v.setup.trim() || null,
      entry_price: Number(v.entry),
      stop_loss: num(v.stop),
      take_profit: num(v.target),
      exit_price: num(v.exit),
      result: v.result,
      r_multiple: r,
      rule_adherence: v.rules === '' ? null : v.rules === 'yes',
      comments: v.comments.trim() || null,
    };
    const response = saved
      ? await supabase.from('backtest_trades').update(row).eq('id', saved.id).select().single()
      : await supabase.from('backtest_trades').insert(row).select().single();
    if (response.error) {
      setBusy(false);
      return setError(response.error.message);
    }
    let current = response.data as HistoryTrade;
    setSaved(current);
    try {
      for (const kind of KINDS) {
        const file = files[kind];
        if (file || removed.includes(kind)) await setScreenshot(current, profile.id, kind, file ?? null);
      }
    } catch {
      // Re-read so a retry knows which files are already in place.
      const fresh = await supabase.from('backtest_trades').select('*').eq('id', current.id).single();
      if (fresh.data) current = fresh.data as HistoryTrade;
      setSaved(current);
      setBusy(false);
      return setError('The record was saved, but a screenshot did not upload. Press Save to try again.');
    }
    toast('Historical record saved');
    if (onSaved) return onSaved(current);
    navigate(`${back}/trades/${current.id}`, { replace: true });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <Card title={`${project.instrument} · ${project.strategy}`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="Historical date" type="date" required min={project.start_date} max={project.end_date} {...bind('historical_date')} />
          <Select label="Market session" {...bind('session')}>
            <option value="">Not set</option>{SESSIONS.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <Select label="Timeframe" {...bind('timeframe')}>{TIMEFRAMES.map((t) => <option key={t}>{t}</option>)}</Select>
          <Select label="Direction" {...bind('direction')}><option value="buy">Buy</option><option value="sell">Sell</option></Select>
          <Input label="Entry price" required {...priceProps} {...bind('entry')} />
          <Input label="Initial stop loss" {...priceProps} {...bind('stop')} />
          <Input label="Take profit" {...priceProps} {...bind('target')} />
          <Input label="Exit price" {...priceProps} {...bind('exit')} />
          <Input label="Setup" maxLength={120} {...bind('setup')} />
          <Select label="Result" {...bind('result')}>
            {Object.entries(HISTORY_RESULTS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Input label="R multiple" type="number" step="0.01" min="-1000" max="1000" {...bind('r')}
            hint={v.r === '' && suggested !== null ? `Leave empty to use ${suggested}` : 'Calculated from entry, stop and exit'} />
          <Select label="Followed rules?" {...bind('rules')}>
            <option value="">Not recorded</option><option value="yes">Yes</option><option value="no">No</option>
          </Select>
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
            <Button variant="secondary" disabled={!v.target} onClick={() => update({ exit: v.target })}>Exit at take profit</Button>
            <Button variant="secondary" disabled={!v.stop} onClick={() => update({ exit: v.stop })}>Exit at stop loss</Button>
            <Button variant="secondary" disabled={!v.entry} onClick={() => update({ exit: v.entry })}>Exit at entry</Button>
            <Button variant="secondary" disabled={Boolean(v.comments)} onClick={() => update({ comments: NOTES })}>Add notes template</Button>
          </div>
          <label className="grid gap-1.5 text-sm font-medium sm:col-span-2 lg:col-span-4">
            Comments
            <textarea rows={v.comments.startsWith('Reason') ? 11 : 4} maxLength={5000} {...bind('comments')} className="w-full rounded-md border border-line bg-bg-2 p-3 text-base font-normal md:text-sm" />
          </label>
        </div>
      </Card>
      <TradeCalculator instrument={project.instrument} direction={v.direction} entry={num(v.entry)} stop={num(v.stop)} target={num(v.target)} exit={num(v.exit)} />
      <ScreenshotFields has={(kind) => Boolean(saved?.[kind === 'before' ? 'before_path' : 'after_path'])}
        files={files} setFiles={setFiles} removed={removed} setRemoved={setRemoved} setError={setError} />
      <ErrorNote>{error}</ErrorNote>
      <div className="flex justify-end gap-2">
        {!onSaved && <Link to={saved ? `${back}/trades/${saved.id}` : back} className={plainLink}>Cancel</Link>}
        <Button type="submit" busy={busy}>Save record</Button>
      </div>
    </form>
  );
}

export default function HistoryTradeFormPage() {
  const { id, tradeId } = useParams();
  const profile = useAuth().profile!;
  const [data, setData] = useState<{ project: Project; trade: HistoryTrade | null }>();
  const [error, setError] = useState('');

  useEffect(() => {
    void Promise.all([
      supabase.from('backtest_projects').select('*').eq('id', id!).eq('owner_id', profile.id).maybeSingle(),
      tradeId
        ? supabase.from('backtest_trades').select('*').eq('id', tradeId).eq('project_id', id!).eq('owner_id', profile.id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]).then(([p, t]) => {
      if (p.error || t.error || !p.data || (tradeId && !t.data)) return setError('Record not found.');
      setData({ project: p.data as Project, trade: t.data as HistoryTrade | null });
    });
  }, [id, tradeId, profile.id]);

  return (
    <>
      <PageHeader title={tradeId ? 'Edit historical record' : 'Add historical record'} />
      {error ? <Empty>{error}</Empty> : data ? <Editor {...data} /> : <Spinner />}
    </>
  );
}
