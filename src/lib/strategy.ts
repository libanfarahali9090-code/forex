// The "Law & Order" worksheets as tap-to-choose options. No imports, so it is easy to test.

/** A question with one answer. */
type Choice = { name: string; options: string[] };
/** `short` is the name on the small tile. */
export type Module = { title: string; short: string; choices?: Choice[]; checks?: string[] };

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

export const MODULES: Module[] = [
  {
    title: 'Market structure', short: 'Structure',
    choices: [{ name: 'Trend', options: ['Uptrend (HH, HL)', 'Downtrend (LH, LL)'] }],
    checks: ['BOS confirmed by body close', 'CHoCH', 'Pullback mapped'],
  },
  {
    title: 'Demand & supply', short: 'S & D',
    choices: [{ name: 'Zone', options: ['Demand', 'Supply'] }, { name: 'Freshness', options: ['Fresh', 'Tested'] }],
    checks: ['Imbalance after order block', 'Zone broke structure'],
  },
  {
    title: 'Liquidity & manipulation', short: 'Liquidity',
    choices: [
      { name: 'Liquidity taken', options: ['Buy-side (BSL)', 'Sell-side (SSL)'] },
      { name: 'Pool', options: ['Equal highs', 'Equal lows', 'Trendline'] },
    ],
    checks: ['Wick sweep', 'Rapid rejection'],
  },
  { title: 'Counter trend break', short: 'Trend break', checks: ['HTF zone reached', 'Counter-trend line broken', 'Confirmation pattern'] },
  {
    title: 'Multiple timeframes', short: 'Timeframes',
    choices: [{ name: 'HTF bias (4H/1H)', options: ['Bullish', 'Bearish'] }],
    checks: ['15M pullback monitored', '5M/1M entry matches HTF'],
  },
  {
    title: 'Orderflow', short: 'Orderflow',
    choices: [{ name: 'In control', options: ['Buyers', 'Sellers'] }],
    checks: ['Zones mitigated in a row', 'Trend continuing', 'Next order block marked'],
  },
  {
    title: 'Imbalance (FVG)', short: 'FVG',
    choices: [{ name: 'Fill status', options: ['Unfilled', 'Partial', 'Filled'] }],
    checks: ['3-candle gap', 'Overlaps S/D or order block', 'Reacted at 50%'],
  },
  { title: 'Zone to zone', short: 'Zone to zone', checks: ['Clear path to target', 'No opposing HTF barrier', 'TP at opposing zone'] },
  {
    title: '15M momentum & 1H orderflow', short: '15M + 1H',
    choices: [{ name: '1H orderflow', options: ['Bullish', 'Bearish'] }],
    checks: ['15M pullback matches 1H', 'Entered on 15M momentum candle'],
  },
];

/** What the trader tapped. Keys are "module/question"; checks use "module/checks". */
export type Picks = Record<string, string[]>;

export function toggle(picks: Picks, key: string, option: string, many: boolean): Picks {
  const now = picks[key] ?? [];
  const next = now.includes(option) ? now.filter((o) => o !== option) : many ? [...now, option] : [option];
  return { ...picks, [key]: next };
}

export const countPicks = (picks: Picks, module: Module) =>
  Object.entries(picks).reduce((n, [key, values]) => n + (key.startsWith(`${module.title}/`) ? values.length : 0), 0);

/** One line for each module used, saved in the trade's notes. */
export function summarise(picks: Picks) {
  return MODULES.flatMap((m) => {
    const parts = (m.choices ?? []).flatMap((c) => (picks[`${m.title}/${c.name}`] ?? []).map((o) => `${c.name}: ${o}`));
    parts.push(...(picks[`${m.title}/checks`] ?? []));
    return parts.length ? [`${m.title}: ${parts.join('; ')}`] : [];
  }).join('\n');
}
