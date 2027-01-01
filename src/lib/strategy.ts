// The scenarios of the trader's strategy. No imports, so it is easy to test.

export const SCENARIOS = ['Scenario 1', 'Scenario 2', 'Scenario 3', 'Scenario 4'];

export const TIMEFRAMES = ['1H', '15M', '5M'] as const;
type Move = 'Up' | 'Down';

/** What 1H, 15M and 5M do in each scenario, when 5M goes up (buy) or down (sell). */
const ALIGNMENT: Record<string, { buy: Move[]; sell: Move[] }> = {
  'Scenario 1': { buy: ['Up', 'Up', 'Up'], sell: ['Down', 'Down', 'Down'] },
  'Scenario 2': { buy: ['Up', 'Up', 'Up'], sell: ['Down', 'Down', 'Down'] },
  'Scenario 3': { buy: ['Down', 'Up', 'Up'], sell: ['Up', 'Down', 'Down'] },
};

export const alignment = (scenario: string, direction: 'buy' | 'sell') => ALIGNMENT[scenario]?.[direction];

export const describe = (moves: Move[]) => TIMEFRAMES.map((t, i) => `${t} ${moves[i]}`).join(', ');
