import { useState } from 'react';
import { Card, Input } from '../../components/ui';
import { lotSize, pipSize, rMultiple } from '../../lib/stats';

type Props = { instrument: string; direction: string; entry: number | null; stop: number | null; target: number | null; exit: number | null };

function remembered(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

/** Live figures for the record being typed. Balance and risk stay on this device and are not saved to the record. */
export default function TradeCalculator({ instrument, direction, entry, stop, target, exit }: Props) {
  const [balance, setBalance] = useState(() => remembered('calc-balance', '10000'));
  const [percent, setPercent] = useState(() => remembered('calc-risk', '1'));
  const keep = (key: string, set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    try { localStorage.setItem(key, e.target.value); } catch { /* preference only */ }
  };

  const side = direction === 'sell' ? -1 : 1;
  const pips = (to: number | null) => (entry && to ? Math.round(((to - entry) * side / pipSize(instrument)) * 10) / 10 : null);
  const r = entry && stop && exit ? rMultiple(entry, stop, exit) : null;
  const planned = entry && stop && target ? rMultiple(entry, stop, target) : null;
  const risk = (Number(balance) * Number(percent)) / 100;
  const lots = entry && stop ? lotSize(instrument, entry, stop, risk) : null;
  const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;
  const show = (n: number | null, suffix: string) => (n === null ? '—' : `${n}${suffix}`);
  const stopPips = pips(stop);

  const figures: [string, string][] = [
    ['Stop distance', stopPips === null ? '—' : `${Math.abs(stopPips)} pips`],
    ['Target distance', show(pips(target), ' pips')],
    ['Planned reward to risk', planned === null ? '—' : `${planned} : 1`],
    ['Result in pips', show(pips(exit), ' pips')],
    ['Result in R', show(r, 'R')],
    ['Amount at risk', risk > 0 ? money(risk) : '—'],
    ['Position size', lots === null ? '—' : `${lots} lots`],
    ['Estimated profit or loss', r !== null && risk > 0 ? money(r * risk) : '—'],
  ];

  return (
    <Card title="Calculator">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Input label="Account balance (USD)" type="number" min="0" step="any" value={balance} onChange={keep('calc-balance', setBalance)} />
        <Input label="Risk per trade (%)" type="number" min="0" max="100" step="0.1" value={percent} onChange={keep('calc-risk', setPercent)} />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line p-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">
        Estimates before spread, commission and swap. Position size is shown for pairs that include USD. Gold pips are 0.10.
      </p>
    </Card>
  );
}
