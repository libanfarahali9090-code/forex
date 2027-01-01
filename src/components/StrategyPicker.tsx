import { alignment, describe, SCENARIOS, TIMEFRAMES } from '../lib/strategy';

type Props = { direction: 'buy' | 'sell'; scenario: string; onScenario: (s: string) => void };

const pill = (on: boolean) => `min-h-9 rounded-full border px-3 text-[13px] leading-tight ${on ? 'border-accent bg-accent-btn font-medium text-on-accent' : 'border-line'}`;

/** Choose a scenario and see what 1H, 15M and 5M should be doing. */
export default function StrategyPicker({ direction, scenario, onScenario }: Props) {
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

    </div>
  );
}
