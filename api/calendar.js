// Fetches today's economic calendar for the News page.
import { parseCalendar } from './_calendar.js';

export default async function handler(request, response) {
  try {
    const feed = await fetch('https://www.myfxbook.com/rss/forex-economic-calendar-events', { signal: AbortSignal.timeout(8000) });
    if (!feed.ok) throw new Error(`Feed answered ${feed.status}`);
    const events = parseCalendar(await feed.text());
    if (!events.length) throw new Error('Feed had no events');
    // Short, so released figures show soon.
    response.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    response.status(200).json({ events });
  } catch (error) {
    console.error(error);
    response.status(502).json({ error: 'The calendar is not available.' });
  }
}
