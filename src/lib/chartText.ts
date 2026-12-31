// Turns the text read from a chart screenshot into trade prices. No imports, so it is easy to test.

export type ChartTrade = { direction: 'buy' | 'sell'; entry: number; stop: number; target: number; date: string };

type Label = { price: number; pips: number; sign: '+' | '-' | '' };

const number = (s: string) => Number(s.replace(',', '.'));

/**
 * The position box on the chart shows two labels, each with a price and its distance from entry in pips.
 * Entry is worked out from both, and they must agree, so a misread digit is rejected.
 */
export function parseChartText(text: string, pip: number): ChartTrade | null {
  const labels: Label[] = [];
  // The price and its pips can be read as one line or two.
  const label = /(?:([-–—+])\s*\$[\d.,]+\s+)?(\d{1,6}[.,]\d{2,5})\s+(\d{1,5}(?:[.,]\d)?)\s*p[il1|]ps/gi;
  for (const [, sign, price, pips] of text.matchAll(label)) {
    labels.push({ price: number(price), pips: number(pips), sign: !sign ? '' : sign === '+' ? '+' : '-' });
  }
  for (const a of labels) {
    for (const b of labels) {
      if (a.price <= b.price) continue;
      // `a` sits above the entry and `b` below it.
      const fromTop = a.price - a.pips * pip;
      const fromBottom = b.price + b.pips * pip;
      if (Math.abs(fromTop - fromBottom) > pip * 0.6) continue;
      // The loss label is the stop. Without a readable sign, the nearer price is taken as the stop.
      const stopOnTop = a.sign === '-' || b.sign === '+' ? true : b.sign === '-' || a.sign === '+' ? false : a.pips <= b.pips;
      const day = text.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
      return {
        direction: stopOnTop ? 'sell' : 'buy',
        entry: Number(((fromTop + fromBottom) / 2).toFixed(5)),
        stop: stopOnTop ? a.price : b.price,
        target: stopOnTop ? b.price : a.price,
        date: day ? `${day[3]}-${day[1]}-${day[2]}` : '',
      };
    }
  }
  return null;
}
