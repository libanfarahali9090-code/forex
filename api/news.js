// The browser cannot read Myfxbook's feed from another site, so this small server function fetches it.
import { parseFeed } from './_feed.js';

export default async function handler(request, response) {
  try {
    const feed = await fetch('https://www.myfxbook.com/rss/latest-forex-news', { signal: AbortSignal.timeout(8000) });
    if (!feed.ok) throw new Error(`Feed answered ${feed.status}`);
    const items = parseFeed(await feed.text());
    if (!items.length) throw new Error('Feed had no items');
    // One fetch serves every visitor for five minutes.
    response.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    response.status(200).json({ items });
  } catch (error) {
    console.error(error);
    response.status(502).json({ error: 'The news feed is not available.' });
  }
}
