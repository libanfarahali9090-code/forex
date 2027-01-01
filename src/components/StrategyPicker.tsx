import { useState } from 'react';
import { alignment, countPicks, describe, MODULES, SCENARIOS, TIMEFRAMES, toggle, type Picks } from '../lib/strategy';

type Props = { direction: 'buy' | 'sell'; scenario: string; onScenario: (s: string) => void; picks: Picks; onPicks: (p: Picks) => void };

const pill = (on: boolean) => `min-h-9 rounded-full border px-3 text-[13px] leading-tight ${on ? 'border-accent bg-accent-btn font-medium text-on-accent' : 'border-line'}`;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={pill(on)}>{children}</button>;
}

/** The trader's strategy as tap-to-choose options: small tiles, with one section's options shown at a time. */
export default function StrategyPicker({ direction, scenario, onScenario, picks, onPicks }: Props) {
  const [open, setOpen] = useState('');
  const current = MODULES.find((m) => m.title === open);
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2" role="group" aria-label="Scenario">
        <span className="text-sm font-medium">Scenario</span>
        {SCENARIOS.map((s) => {
          const number = s.replace('Scenario ', '');
          return (
            <button key={s} type="button" aria-label={s} aria-pressed={scenario === s} onClick={() => onScenario(scenario === s ? '' : s)}
              className={`${pill(scenario === s)} flex-1`}>
              {number}
            </button>
          );
        })}
      </div>

      {alignment(scenario, direction) && (
        <div className="grid gap-1" aria-live="polite">
          {(['buy', 'sell'] as const).map((side) => {
            const moves = alignment(scenario, side)!;
            const on = side === direction;
            return (
              <div key={side} aria-current={on || undefined} aria-label={`${side}: ${describe(moves)}`}
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${on ? 'border-accent bg-accent/10' : 'border-line opacity-60'}`}>
                <span aria-hidden className="w-8 text-[11px] font-bold uppercase">{side}</span>
                {TIMEFRAMES.map((t, i) => (
                  <span key={t} aria-hidden className="flex-1 text-center text-xs whitespace-nowrap">
                    {t} <b className={moves[i] === 'Up' ? 'text-success' : 'text-danger'}>{moves[i] === 'Up' ? '▲ Up' : '▼ Down'}</b>
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        {MODULES.map((m) => {
          const count = countPicks(picks, m);
          return (
            <button key={m.title} type="button" aria-expanded={open === m.title} aria-label={`${m.title}${count ? `, ${count} chosen` : ''}`}
              onClick={() => setOpen(open === m.title ? '' : m.title)}
              className={`relative min-h-11 rounded-lg border px-1 text-xs leading-tight font-medium ${open === m.title ? 'border-accent bg-accent/15 text-accent' : count ? 'border-accent/60' : 'border-line'}`}>
              {m.short}
              {count > 0 && <span aria-hidden className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-accent-btn text-[10px] text-on-accent">{count}</span>}
            </button>
          );
        })}
      </div>

      {current && (
        <div className="grid gap-2 rounded-lg border border-accent/40 p-2.5">
          <p className="text-xs font-semibold">{current.title}</p>
          {current.choices?.map((c) => {
            const key = `${current.title}/${c.name}`;
            return (
              <div key={c.name} role="group" aria-label={c.name} className="flex flex-wrap items-center gap-1.5">
                <span className="w-full text-xs text-muted">{c.name}</span>
                {c.options.map((o) => (
                  <Chip key={o} on={Boolean(picks[key]?.includes(o))} onClick={() => onPicks(toggle(picks, key, o, false))}>{o}</Chip>
                ))}
              </div>
            );
          })}
          {current.checks && (
            <div role="group" aria-label={`${current.title} checklist`} className="flex flex-wrap items-center gap-1.5">
              <span className="w-full text-xs text-muted">Tick what you saw</span>
              {current.checks.map((o) => (
                <Chip key={o} on={Boolean(picks[`${current.title}/checks`]?.includes(o))} onClick={() => onPicks(toggle(picks, `${current.title}/checks`, o, true))}>{o}</Chip>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
