// Turns the text read from a chart screenshot into trade prices. No imports, so it is easy to test.

export type ChartTrade = { direction: 'buy' | 'sell'; entry: number; stop: number; target: number; date: string };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "2,662.50" is written as "2662.50", or only the digits after the comma would be read. */
const ungroup = (text: string) => text.replace(/(\d),(?=\d{3}\.\d)/g, '$1');

/**
 * The date written in the picture, as YYYY-MM-DD. Only dates with a year count. If the picture holds two
 * different dates there is no telling which is the trade's, so none is used.
 */
export function findDate(text: string): string {
  const found = new Set<string>();
  const add = (year: string, month: number, day: string) => {
    const iso = `${year.length === 2 ? '20' : ''}${year}-${String(month).padStart(2, '0')}-${day.padStart(2, '0')}`;
    const date = new Date(`${iso}T00:00:00Z`);
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso)) found.add(iso);
  };
  // 14 Jan '25 or 14 Jan 2025
  for (const [, day, month, short, long] of text.matchAll(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s*(?:['’‘`´"“”]\s?(\d{2})|(20\d{2}))\b/gi)) {
    add(short ?? long, MONTHS.indexOf(month.toLowerCase()) + 1, day);
  }
  for (const [, year, month, day] of text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) add(year, Number(month), day);
  for (const [, month, day, year] of text.matchAll(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/g)) add(year, Number(month), day);
  return found.size === 1 ? [...found][0] : '';
}

type Label = { price: number; pips: number; sign: '+' | '-' | '' };

const number = (s: string) => Number(s.replace(',', '.'));

/**
 * The position box on the chart shows two labels, each with a price and its distance from entry in pips.
 * Entry is worked out from both, and they must agree, so a misread digit is rejected.
 */
export function parseChartText(text: string, pip: number): ChartTrade | null {
  const labels: Label[] = [];
  // The price and its pips can be read as one line or two.
  const label = /(?:([-–—+])\s*\$[\d.,]+\s+)?(\d{1,6}[.,]\d{2,5})\s+(?:\d{1,6}[.,]\d{3,5}\s+)?(\d{1,5}(?:[.,]\d)?)\s*p[il1|][pf]s?/gi;
  for (const [, sign, price, pips] of ungroup(text).matchAll(label)) {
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
      return {
        direction: stopOnTop ? 'sell' : 'buy',
        entry: Number(((fromTop + fromBottom) / 2).toFixed(5)),
        stop: stopOnTop ? a.price : b.price,
        target: stopOnTop ? b.price : a.price,
        date: findDate(text),
      };
    }
  }
  return repairTarget(ungroup(text), pip);
}

/**
 * Small writing can lose its decimal points: "1.06468 46.8 pips" is read as "106468 468 pips". The points are
 * put back only where both labels then give the same entry, and only one such answer exists.
 */
function repairTarget(text: string, pip: number): ChartTrade | null {
  const places = Math.round(-Math.log10(pip));
  // The chart writes a price with one more decimal than a pip.
  const price = (s: string) => /[.,]/.test(s) ? number(s) : Number(s) / 10 ** (places + 1);
  const distances = (s: string) => /[., ]/.test(s) ? [number(s.replace(' ', '.'))] : [Number(s), Number(s) / 10];
  // "pips" in small writing comes out as pps, pgs, pes and the like.
  const end = String.raw`\s*p[a-z1|]{1,3}\b`;
  const stops = [...text.matchAll(new RegExp(String.raw`[-–—~]\s*[$sS]?[\d.,]*\d\s+(\d{1,6}(?:[.,]\d{2,5})?)\s+(\d{1,5}(?:[.,]\d)?)` + end, 'gi'))];
  const targets = [...text.matchAll(new RegExp(String.raw`\+.*?\b(\d{1,6}[.,]?\d{2,5})\s+(\d{1,4}(?:[., ]?\d)?)` + end, 'gi'))];
  const found = new Map<string, ChartTrade>();
  for (const [, stopText, riskText] of stops) {
    for (const [, targetText, rewardText] of targets) {
      const stop = price(stopText);
      const target = price(targetText);
      {
        const side = target < stop ? -1 : 1; // +1 when the take profit is above the stop: a buy.
        for (const risk of distances(riskText)) for (const reward of distances(rewardText)) {
          const fromStop = stop + side * risk * pip;
          const fromTarget = target - side * reward * pip;
          if (Math.abs(fromStop - fromTarget) > pip * 0.6) continue;
          const entry = Number(((fromStop + fromTarget) / 2).toFixed(5));
          found.set(`${entry} ${stop} ${target}`, { direction: side === 1 ? 'buy' : 'sell', entry, stop, target, date: findDate(text) });
        }
      }
    }
  }
  return found.size === 1 ? [...found.values()][0] : null;
}

/** A finished trade says "Won" or "Lost" in the position box: it left at take profit or at the stop. */
export function finishedExit(text: string, trade: ChartTrade): number | null {
  // Small writing often turns the W of "Won" into a V.
  const won = /\b(?:w|v{1,2})[o0]n\s*\+/i.test(text);
  const lost = /\bl[o0]st\s*[-–—]/i.test(text);
  return won === lost ? null : won ? trade.target : trade.stop;
}

/**
 * Where price is now, from the "Running" profit or loss of the position box. Its size compared with the
 * amount at risk gives the result in R.
 */
export function runningExit(text: string, trade: ChartTrade): number | null {
  // The running amount also has a sign, so it is taken out before looking for the amount at risk.
  const risk = text.replace(/running\s*[-–—+]\s*\$\s*[\d.,]+/gi, '').match(/[-–—]\s*\$\s*([\d,]+\.\d{2})/);
  const running = text.match(/running\s*([-–—+])\s*\$\s*([\d,]+\.\d{2})/i);
  if (!risk || !running) return null;
  const amount = (s: string) => Number(s.replaceAll(',', ''));
  if (!amount(risk[1])) return null;
  const r = ((running[1] === '+' ? 1 : -1) * amount(running[2])) / amount(risk[1]);
  const exit = trade.entry + (trade.direction === 'buy' ? 1 : -1) * r * Math.abs(trade.entry - trade.stop);
  // A running trade is still between its stop and take profit, so anything outside them was misread.
  const slack = Math.abs(trade.target - trade.stop) * 0.02;
  if (exit < Math.min(trade.stop, trade.target) - slack || exit > Math.max(trade.stop, trade.target) + slack) return null;
  return Number(exit.toFixed(5));
}

export type StopLabel = { entry: number; stop: number; date: string };

/**
 * Used when only the loss label is in the picture. The trader's BUY or SELL says which side of the stop the
 * entry is on. The minus sign is required, so a take profit label is never taken for the stop.
 */
export function parseStopLabel(text: string, pip: number, direction: 'buy' | 'sell'): StopLabel | null {
  const found = [...ungroup(text).matchAll(/[-–—]\s*\$[\d.,]+\s+(\d{1,6}[.,]\d{2,5})\s+(?:\d{1,6}[.,]\d{3,5}\s+)?(\d{1,5}(?:[.,]\d)?)\s*p[il1|][pf]s?/gi)];
  if (found.length !== 1 || (pip <= 0.01 && /^\d{3,}$/.test(found[0][2]))) return null;
  const stop = number(found[0][1]);
  const entry = stop + (direction === 'buy' ? 1 : -1) * number(found[0][2]) * pip;
  return { stop, entry: Number(entry.toFixed(5)), date: findDate(text) };
}

/**
 * Small writing often garbles the take profit's "pips", while its price still reads well. The money on the two
 * labels checks that price instead: reward and risk are in the same proportion as the gain and the loss. The
 * stop label still has to be complete, as it says where the entry is.
 */
export function parseByMoney(text: string, pip: number): ChartTrade | null {
  const source = ungroup(text);
  const places = Math.round(-Math.log10(pip));
  // A lost decimal point is put back: the chart writes a price with one more decimal than a pip.
  const price = (s: string) => /[.,]/.test(s) ? number(s) : Number(s) / 10 ** (places + 1);
  const stops = [...source.matchAll(/[-–—~]\s*\$\s*(\d+[.,]\d{2})\s+(\d{1,6}(?:[.,]\d{2,5})?)\s+(\d{1,4}(?:[.,]\d)?)\s*p[a-z1|]{1,3}\b/gi)];
  // The plus sign is often lost or read as a letter, but a gain is never written with a minus.
  const targets = [...source.matchAll(/(?<![-–—~][\s$]{0,2}|[\d.,])[$§s]\s*(\d+[.,]\d{2})\s+(\d{1,6}[.,]?\d{2,5})(?!\d)/g)];
  const found = new Map<string, ChartTrade>();
  for (const [, lossText, stopText, pipsText] of stops) {
    const stop = price(stopText);
    // "21.2 pips" can lose its point too.
    const risks = /[.,]/.test(pipsText) ? [number(pipsText)] : [Number(pipsText), Number(pipsText) / 10];
    for (const [, gainText, targetText] of targets) {
      const target = price(targetText);
      const side = target > stop ? 1 : -1;
      for (const risk of risks) {
        const entry = stop + side * risk * pip;
        const reward = (side * (target - entry)) / pip;
        const expected = (risk * number(gainText)) / number(lossText);
        if (!(expected > 0) || Math.abs(reward - expected) > Math.max(0.6, expected * 0.01)) continue;
        const value = Number(entry.toFixed(5));
        found.set(`${value} ${stop} ${target}`, { direction: side > 0 ? 'buy' : 'sell', entry: value, stop, target, date: findDate(text) });
      }
    }
  }
  // A screen's dots can spoil one digit of the take profit. The money then gives the price, as long as what
  // was read differs from it by no more than that one digit.
  if (!found.size) {
    for (const [, lossText, stopText, pipsText] of stops) {
      const stop = price(stopText);
      const risk = /[.,]/.test(pipsText) ? number(pipsText) : Number(pipsText) / 10;
      for (const [, gainText, targetText] of targets) {
        const read = price(targetText);
        const side = read > stop ? 1 : -1;
        const reward = Math.round((risk * number(gainText) / number(lossText)) * 10) / 10;
        const entry = Number((stop + side * risk * pip).toFixed(5));
        const target = Number((entry + side * reward * pip).toFixed(5));
        const digits = (n: number) => n.toFixed(places + 1).replace('.', '');
        const [a, b] = [digits(read), digits(target)];
        if (!(reward > 0) || a.length !== b.length || [...a].filter((d, i) => d !== b[i]).length > 1) continue;
        found.set(`${entry} ${stop} ${target}`, { direction: side > 0 ? 'buy' : 'sell', entry, stop, target, date: findDate(text) });
      }
    }
  }
  // Two answers that both fit mean a digit cannot be trusted.
  return found.size === 1 ? [...found.values()][0] : null;
}
