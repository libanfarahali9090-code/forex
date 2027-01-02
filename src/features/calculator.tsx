import { useEffect, useRef, useState } from 'react';
import { Card, Input, PageHeader } from '../components/ui';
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

const chip = 'h-9 flex-1 rounded-lg border text-sm font-medium transition active:scale-95 motion-reduce:transition-none';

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

  const note = lots === null ? (pips > 0 && needed && !(Number(rate) > 0) ? `Enter the ${needed} price.` : 'Enter your stop loss in pips.')
    : lots === 0 ? 'This risk is too small for 0.01 lots.'
      : `${Math.round(lots * (pair === 'XAUUSD' ? 100 : 100_000)).toLocaleString('en-US')} ${pair === 'XAUUSD' ? 'ounces' : 'units'}`;

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <PageHeader title="Position calculator" />

      <section className="rise relative overflow-hidden rounded-2xl border border-accent/30 bg-card p-5 text-center shadow-card">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-56 -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" />
        <div aria-hidden className="relative">
          <p className="text-sm text-muted">Position size</p>
          <p className={`mt-1 text-5xl font-bold tracking-tight tabular-nums transition-colors ${lots ? 'text-accent' : 'text-muted'}`}>
            {lots === null ? '0.00' : shownLots.toFixed(2)}<span className="ml-2 text-xl font-semibold">lots</span>
          </p>
          <p className="mt-1 text-sm text-muted">{note}</p>
          <div className="mt-4 flex h-2 gap-1 overflow-hidden rounded-full">
            <span className="rounded-full bg-danger transition-all duration-500 motion-reduce:transition-none" style={{ width: `${riskShare}%` }} />
            <span className="flex-1 rounded-full bg-success" />
          </div>
          <div className="mt-3 flex items-end justify-between gap-2 text-left">
            <div>
              <p className="text-xs text-muted">Risk</p>
              <p className="font-semibold text-danger tabular-nums">{risk > 0 ? money(shownRisk) : '—'}</p>
            </div>
            {ratio !== null && (
              <p key={ratio} className="rise rounded-full border border-line px-3 py-1 text-sm font-semibold tabular-nums">
                {Math.round(ratio * 100) / 100} : 1
              </p>
            )}
            <div className="text-right">
              <p className="text-xs text-muted">Profit at target</p>
              <p className="font-semibold text-success tabular-nums">{reward === null ? '—' : money(shownReward)}</p>
            </div>
          </div>
        </div>
        <p role="status" className="sr-only">
          {lots === null ? note : `Position size ${lots.toFixed(2)} lots. Risk ${money(risk)}.${reward === null ? '' : ` Profit at target ${money(reward)}.`}`}
        </p>
      </section>

      <Card className="rise [animation-delay:80ms]">
        <div className="grid gap-4">
          <div role="group" aria-label="Pair" className="grid grid-cols-4 gap-1 rounded-xl bg-bg p-1">
            {PAIRS.map((i) => (
              <button key={i} type="button" aria-pressed={pair === i} onClick={() => keep('calc-pair', setPair, i)}
                className={`h-10 rounded-lg text-xs font-semibold transition active:scale-95 motion-reduce:transition-none sm:text-sm ${pair === i ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
                {i}
              </button>
            ))}
          </div>

          {needed && (
            <div key={needed} className="rise">
              <Input label={`${needed} price now`} type="number" inputMode="decimal" min="0" step="any" value={rate}
                onChange={(e) => setRates({ ...rates, [needed]: e.target.value })} />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input label="Stop loss (pips)" type="number" inputMode="decimal" min="0" step="any" placeholder="20" value={stop} onChange={(e) => setStop(e.target.value)} />
            <Input label="Take profit (pips)" type="number" inputMode="decimal" min="0" step="any" placeholder="Optional" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>

          <Input label="Balance (USD)" type="number" inputMode="decimal" min="0" step="any" value={balance} onChange={(e) => keep('calc-balance', setBalance, e.target.value)} />

          <div className="grid gap-2">
            <Input label="Risk (%)" type="number" inputMode="decimal" min="0" max="100" step="any" value={percent} onChange={(e) => keep('calc-risk', setPercent, e.target.value)} />
            <div className="flex gap-2">
              {RISKS.map((r) => (
                <button key={r} type="button" aria-pressed={percent === r} onClick={() => keep('calc-risk', setPercent, r)}
                  className={`${chip} ${percent === r ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted hover:text-text'}`}>
                  {r}%
                </button>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <p className="text-xs text-muted">Estimate before spread, commission and swap. Lot size is rounded down.</p>
    </div>
  );
}
