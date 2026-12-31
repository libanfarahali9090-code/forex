// Reads Myfxbook's public economic calendar feed. Each description holds a small table:
// Time left, Impact, Previous, Consensus, Actual.
import { decode, plain, tag } from './_feed.js';

export function parseCalendar(xml) {
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].map(([, item]) => {
    const time = Date.parse(tag(item, 'pubDate'));
    const rows = decode(tag(item, 'description')).match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
    const cells = [...(rows[1] ?? '').matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    const value = (i) => plain(cells[i] ?? '');
    return {
      title: plain(tag(item, 'title')),
      time: Number.isNaN(time) ? '' : new Date(time).toISOString(),
      country: tag(item, 'link').match(/forex-economic-calendar\/([a-z-]+)\//i)?.[1].toLowerCase() ?? '',
      impact: (cells[1] ?? '').match(/sprite-(high|medium|low)-impact/i)?.[1].toLowerCase() ?? 'none',
      previous: value(2),
      consensus: value(3),
      actual: value(4),
    };
  }).filter((event) => event.title && event.time).sort((a, b) => a.time.localeCompare(b.time));
}
