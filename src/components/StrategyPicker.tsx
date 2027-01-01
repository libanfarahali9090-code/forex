import { countPicks, MODULES, SCENARIOS, toggle, type Picks } from '../lib/strategy';

type Props = { scenario: string; onScenario: (s: string) => void; picks: Picks; onPicks: (p: Picks) => void };

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-10 rounded-lg border px-3 text-sm ${on ? 'border-accent bg-accent/15 font-medium text-accent' : 'border-line text-muted'}`}>
      {children}
    </button>
  );
}

/** The trader's strategy as tap-to-choose options. */
export default function StrategyPicker({ scenario, onScenario, picks, onPicks }: Props) {
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Scenario">
        {SCENARIOS.map((s) => <Chip key={s} on={scenario === s} onClick={() => onScenario(scenario === s ? '' : s)}>{s}</Chip>)}
      </div>
      {MODULES.map((m) => {
        const count = countPicks(picks, m);
        return (
          <details key={m.title} className="rounded-lg border border-line px-3">
            <summary className="cursor-pointer py-2.5 text-sm font-medium">
              {m.title}{count > 0 && <span className="ml-2 text-accent">✓ {count}</span>}
            </summary>
            <div className="grid gap-3 pb-3">
              {m.choices?.map((c) => {
                const key = `${m.title}/${c.name}`;
                return (
                  <div key={c.name} role="group" aria-label={c.name}>
                    <p className="pb-1.5 text-xs text-muted">{c.name}</p>
                    <div className="flex flex-wrap gap-2">
                      {c.options.map((o) => (
                        <Chip key={o} on={Boolean(picks[key]?.includes(o))} onClick={() => onPicks(toggle(picks, key, o, false))}>{o}</Chip>
                      ))}
                    </div>
                  </div>
                );
              })}
              {m.checks && (
                <div role="group" aria-label={`${m.title} checklist`} className="flex flex-wrap gap-2">
                  {m.checks.map((o) => (
                    <Chip key={o} on={Boolean(picks[`${m.title}/checks`]?.includes(o))} onClick={() => onPicks(toggle(picks, `${m.title}/checks`, o, true))}>{o}</Chip>
                  ))}
                </div>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
