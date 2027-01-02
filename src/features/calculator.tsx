import { ArrowLeftRight, Percent, Scale, ShieldAlert, Tag, Target, Wallet, type LucideIcon, Info, OctagonX } from 'lucide-react';
import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';
import { Card, PageHeader } from '../components/ui';
import { lotsForPips, rateFor } from '../lib/stats';

// More pairs than the journal records; nothing here is saved to the account.
const PAIRS = ['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'XAUUSD', 'EURJPY', 'GBPJPY', 'EURGBP', 'EURAUD'];
const RISKS = ['0.5', '1', '2'];

function remembered(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Counts from the number on screen to the new one. */
function useCount(value: number) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let began: number | undefined;
    const step = (now: number) => {
      began ??= now;
      const t = still ? 1 : Math.min((now - began) / 350, 1);
      from.current = start + (value - start) * (1 - (1 - t) ** 3);
      setShown(from.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

const chip = 'h-11 flex-1 rounded-xl border text-sm font-semibold transition active:scale-95 motion-reduce:transition-none';
const box = 'flex min-w-0 items-center gap-3 rounded-xl border border-line bg-bg-2 p-2 pr-3 focus-within:border-accent';

const Icon = ({ icon: I, tint }: { icon: LucideIcon; tint: string }) => (
  <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${tint}`}><I className="size-5" /></span>
);

/** A number with a picture and one word. `name` is the full meaning, for screen readers. */
function Field({ icon, tint, word, name, unit, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  icon: LucideIcon; tint: string; word: string; name: string; unit?: string;
}) {
  const id = useId();
  return (
    <div className={box}>
      <Icon icon={icon} tint={tint} />
      <label htmlFor={id} className="min-w-0 flex-1">
        <span aria-hidden className="block truncate text-xs text-muted">{word}</span>
        <input id={id} aria-label={name} type="number" inputMode="decimal" min="0" step="any" {...props}
          className="w-full min-w-0 bg-transparent text-lg font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-muted/60" />
      </label>
      {unit && <span aria-hidden className="text-xs text-muted">{unit}</span>}
    </div>
  );
}

/** Position size before a trade. Nothing here is saved to the account. */
export default function CalculatorPage() {
  // The same keys as the backtest calculator, so balance and risk are typed once.
  const [balance, setBalance] = useState(() => remembered('calc-balance', '10000'));
  const [percent, setPercent] = useState(() => remembered('calc-risk', '1'));
  const [pair, setPair] = useState(() => {
    const saved = remembered('calc-pair', PAIRS[0]);
    return PAIRS.includes(saved) ? saved : PAIRS[0];
  });
  // Prices move, so they are not remembered between visits.
  const [rates, setRates] = useState<Record<string, string>>({});
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');
  const keep = (key: string, set: (v: string) => void, value: string) => {
    set(value);
    try { localStorage.setItem(key, value); } catch { /* preference only */ }
  };

  const risk = (Number(balance) * Number(percent)) / 100;
  const pips = Number(stop);
  const needed = rateFor(pair);
  const rate = needed ? rates[needed] ?? '' : '';
  const lots = lotsForPips(pair, pips, risk, Number(rate));
  const ratio = pips > 0 && Number(target) > 0 ? Number(target) / pips : null;
  const reward = ratio !== null && risk > 0 ? risk * ratio : null;

  const shownLots = useCount(lots ?? 0);
  const shownRisk = useCount(risk > 0 ? risk : 0);
  const shownReward = useCount(reward ?? 0);
  // Share of the bar taken by the stop; the rest is the target.
  const riskShare = ratio === null ? 100 : 100 / (1 + ratio);

  const note = lots === null ? (pips > 0 && needed && !(Number(rate) > 0) ? `Add ${needed} price` : 'Add your stop')
    : lots === 0 ? 'Risk too small'
      : `${Math.round(lots * (pair === 'XAUUSD' ? 100 : 100_000)).toLocaleString('en-US')} ${pair === 'XAUUSD' ? 'ounces' : 'units'}`;

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <PageHeader title="Calculator" />

      <section className="rise relative overflow-hidden rounded-2xl border border-accent/30 bg-card p-4 text-center shadow-card sm:p-5">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-56 -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" />
        <div aria-hidden className="relative">
          <p className={`text-6xl font-bold tracking-tight tabular-nums transition-colors ${lots ? 'text-accent' : 'text-muted'}`}>
            {lots === null ? '0.00' : shownLots.toFixed(2)}<span className="ml-2 text-xl font-semibold">lots</span>
          </p>
          <p className="mt-1 text-sm text-muted">{note}</p>
          <div className="mt-4 flex h-2 gap-1 overflow-hidden rounded-full">
            <span className="rounded-full bg-danger transition-all duration-500 motion-reduce:transition-none" style={{ width: `${riskShare}%` }} />
            <span className="flex-1 rounded-full bg-success" />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {([
              [ShieldAlert, 'bg-danger/15 text-danger', 'text-danger', risk > 0 ? money(shownRisk) : '—', 'Risk'],
              [Scale, 'bg-info/15 text-info', 'text-text', ratio === null ? '—' : `${Math.round(ratio * 100) / 100} : 1`, 'Ratio'],
              [Target, 'bg-success/15 text-success', 'text-success', reward === null ? '—' : money(shownReward), 'Profit'],
            ] as const).map(([picture, tint, color, value, word]) => (
              <div key={word} className="flex min-w-0 flex-col items-center gap-1">
                <Icon icon={picture} tint={`rounded-full! ${tint}`} />
                <span className={`max-w-full truncate text-sm font-semibold tabular-nums sm:text-base ${color}`}>{value}</span>
                <span className="text-xs text-muted">{word}</span>
              </div>
            ))}
          </div>
        </div>
        <p role="status" className="sr-only">
          {lots === null ? note : `Position size ${lots.toFixed(2)} lots. Risk ${money(risk)}.${reward === null ? '' : ` Profit at target ${money(reward)}.`}`}
        </p>
      </section>

      <Card className="rise [animation-delay:80ms]">
        <div className="grid gap-3">
          <div className={box}>
            <Icon icon={ArrowLeftRight} tint="bg-accent/15 text-accent" />
            <select aria-label="Pair" value={pair} onChange={(e) => keep('calc-pair', setPair, e.target.value)}
              className="h-10 min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none [&>option]:bg-card">
              {PAIRS.map((i) => <option key={i}>{i}</option>)}
            </select>
          </div>

          {needed && (
            <div key={needed} className="rise">
              <Field icon={Tag} tint="bg-warn/15 text-warn" word={needed} name={`${needed} price now`} value={rate}
                onChange={(e) => setRates({ ...rates, [needed]: e.target.value })} />
            </div>
          )}

          <Field icon={OctagonX} tint="bg-danger/15 text-danger" word="Stop loss" name="Stop loss (pips)" unit="pips" placeholder="20" value={stop} onChange={(e) => setStop(e.target.value)} />
          <Field icon={Target} tint="bg-success/15 text-success" word="Take profit" name="Take profit (pips)" unit="pips" placeholder="40" value={target} onChange={(e) => setTarget(e.target.value)} />

          <Field icon={Wallet} tint="bg-info/15 text-info" word="Balance" name="Balance (USD)" unit="USD" value={balance} onChange={(e) => keep('calc-balance', setBalance, e.target.value)} />
          <Field icon={Percent} tint="bg-warn/15 text-warn" word="Risk" name="Risk (%)" unit="%" max="100" value={percent} onChange={(e) => keep('calc-risk', setPercent, e.target.value)} />
          <div className="flex gap-2">
            {RISKS.map((r) => (
              <button key={r} type="button" aria-pressed={percent === r} onClick={() => keep('calc-risk', setPercent, r)}
                className={`${chip} ${percent === r ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-text'}`}>
                {r}%
              </button>
            ))}
          </div>
        </div>
      </Card>

      <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
        <Info className="size-3.5" aria-hidden />Estimate, before broker costs
      </p>
    </div>
  );
}
