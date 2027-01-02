import { useState } from 'react';
import { Card, Input, PageHeader, Select } from '../components/ui';
import { lotSize, pipSize } from '../lib/stats';
import { INSTRUMENTS } from './journal/data';

function remembered(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Position size before a trade. Nothing here is saved to the account. */
export default function CalculatorPage() {
  // The same keys as the backtest calculator, so balance and risk are typed once.
  const [balance, setBalance] = useState(() => remembered('calc-balance', '10000'));
  const [percent, setPercent] = useState(() => remembered('calc-risk', '1'));
  const [pair, setPair] = useState(INSTRUMENTS[0]);
  const [stop, setStop] = useState('');
  const [target, setTarget] = useState('');
  const keep = (key: string, set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    try { localStorage.setItem(key, e.target.value); } catch { /* preference only */ }
  };

  const risk = (Number(balance) * Number(percent)) / 100;
  const pips = Number(stop);
  const lots = risk > 0 && pips > 0 ? lotSize(pair, 0, pips * pipSize(pair), risk) : null;
  const ratio = pips > 0 && Number(target) > 0 ? Number(target) / pips : null;

  const figures: [string, string][] = [
    ['Money at risk', risk > 0 ? money(risk) : '—'],
    ['Money at target', ratio === null || !(risk > 0) ? '—' : money(risk * ratio)],
    ['Reward to risk', ratio === null ? '—' : `${Math.round(ratio * 100) / 100} : 1`],
  ];

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      <PageHeader title="Position calculator" />
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <Input label="Balance (USD)" type="number" inputMode="decimal" min="0" step="any" value={balance} onChange={keep('calc-balance', setBalance)} />
          <Input label="Risk (%)" type="number" inputMode="decimal" min="0" max="100" step="any" value={percent} onChange={keep('calc-risk', setPercent)} />
          <div className="col-span-2">
            <Select label="Pair" value={pair} onChange={(e) => setPair(e.target.value)}>
              {INSTRUMENTS.map((i) => <option key={i}>{i}</option>)}
            </Select>
          </div>
          <Input label="Stop loss (pips)" type="number" inputMode="decimal" min="0" step="any" placeholder="20" value={stop} onChange={(e) => setStop(e.target.value)} />
          <Input label="Take profit (pips)" type="number" inputMode="decimal" min="0" step="any" placeholder="Optional" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
      </Card>
      <Card>
        <div aria-live="polite" className="text-center">
          <p className="text-sm text-muted">Position size</p>
          <p className="mt-1 text-4xl font-bold text-accent tabular-nums">{lots === null ? '—' : `${lots.toFixed(2)} lots`}</p>
          <p className="mt-1 text-sm text-muted">
            {lots === null ? 'Enter your stop loss in pips.' : lots === 0 ? 'This risk is too small for 0.01 lots.' : `${Math.round(lots * 100_000).toLocaleString('en-US')} units`}
          </p>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {figures.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-line p-2 text-center">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums sm:text-base">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="text-xs text-muted">Estimate before spread, commission and swap. Lot size is rounded down.</p>
    </div>
  );
}
