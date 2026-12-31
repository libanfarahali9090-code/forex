// Which filter buttons a headline belongs under. No imports, so it is easy to test.
// Currency codes and "US" must be in capitals, so words like "us" or "European" do not count.
export const TOPICS: [string, RegExp[]][] = [
  ['USD', [/USD|\bU\.?S\b|\bFed\b|\bFOMC\b/, /\b(dollar|greenback)\b/i]],
  ['EUR', [/EUR(?![a-z])|\bECB\b/, /\beuro(zone)?\b/i]],
  ['GBP', [/GBP|\bBoE\b/, /\b(pound|sterling|bank of england)\b/i]],
  ['JPY', [/JPY|\bBoJ\b/, /\b(yen|bank of japan)\b/i]],
  ['Gold', [/XAU|XAG/, /\b(gold|silver)\b/i]],
  ['Oil', [/\bWTI\b|\bOPEC\b/, /\b(oil|crude|brent)\b/i]],
  ['Stocks', [/\b(FTSE|DAX|CAC|Nasdaq|Nikkei|Dow Jones)\b|S&P/, /\b(shares?|stocks?|equit(y|ies))\b/i]],
  ['Crypto', [/\bBTC\b/, /\b(crypto\w*|bitcoin|ethereum)\b/i]],
];

export const topicsOf = (text: string) => TOPICS.filter(([, patterns]) => patterns.some((p) => p.test(text))).map(([name]) => name);
