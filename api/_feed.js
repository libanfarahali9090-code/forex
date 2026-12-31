// Reads the items of Myfxbook's public RSS feed. Files starting with "_" are not served by Vercel.
const SITE = 'https://www.myfxbook.com';
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
  if (code[0] !== '#') return NAMED[code.toLowerCase()] ?? all;
  const number = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return number <= 0x10ffff ? String.fromCodePoint(number) : all;
});

export const tag = (item, name) => (item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '')
  .replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '').trim();

/** Plain text only, so nothing from the feed is ever treated as markup. */
export const plain = (html) => decode(decode(html).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

function address(value) {
  try {
    const url = new URL(decode(value), SITE);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href.replace(/^http:/, 'https:') : '';
  } catch {
    return '';
  }
}

export function parseFeed(xml) {
  return [...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>|<item>([\s\S]*?)<\/item>/gi)].map(([, a, b]) => {
    const item = a ?? b;
    const link = address(tag(item, 'link'));
    const time = Date.parse(tag(item, 'pubDate'));
    const summary = plain(tag(item, 'description'));
    const image = item.match(/<media:content[^>]*\burl="([^"]+)"/i)?.[1];
    return {
      title: plain(tag(item, 'title')),
      link: link.startsWith(`${SITE}/`) ? link : '',
      date: Number.isNaN(time) ? '' : new Date(time).toISOString(),
      summary: summary.length > 180 ? `${summary.slice(0, 177).trimEnd()}…` : summary,
      image: image ? address(image) : '',
    };
  }).filter((item) => item.title && item.link);
}
