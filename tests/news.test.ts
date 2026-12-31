import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-expect-error plain JavaScript used by the server function
import { parseFeed } from '../api/_feed.js';
import { topicsOf } from '../src/lib/newsTopics.ts';

test('reads feed items as plain text with safe links', () => {
  const xml = `<rss><channel><title>x</title><item><title>Gold &amp; Oil</title><link>/news/a/1</link>
    <pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[<p>Prices <b>rose</b>.</p><img src="x">]]></description></item>
    <item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>`;
  assert.deepEqual(parseFeed(xml), [{
    title: 'Gold & Oil', link: 'https://www.myfxbook.com/news/a/1', date: '2026-12-31T10:00:00.000Z', summary: 'Prices rose .', image: '',
  }]);
});

test('sorts headlines into topics', () => {
  assert.deepEqual(topicsOf('USD/CHF builds bullish steam'), ['USD']);
  assert.deepEqual(topicsOf('Gold Edges Higher'), ['Gold']);
  assert.deepEqual(topicsOf('European Shares Mostly Lower'), ['Stocks']);
  assert.deepEqual(topicsOf('Nothing here for business'), []);
});

test('does not mistake ordinary words for currencies', () => {
  assert.deepEqual(topicsOf('They tell us about the Federal budget in European terms'), []);
  assert.deepEqual(topicsOf('US stocks rise as EURUSD slips'), ['USD', 'EUR', 'Stocks']);
});

test('reads calendar rows from the feed', async () => {
  // @ts-expect-error plain JavaScript used by the server function
  const { parseCalendar } = await import('../api/_calendar.js');
  const table = `<table><tr><th>Time left</th><th>Impact</th><th>Previous</th><th>Consensus</th><th>Actual</th></tr>
    <tr><td>-70 seconds</td><td><span class='sprite sprite-common sprite-high-impact'></span></td><td>8.0%</td><td>7.2%</td><td> 4.8%</td></tr></table>`;
  const escaped = table.replaceAll('<', '&#60;').replaceAll('>', '&#62;');
  const xml = `<rss><channel><item><title>Retail Sales YoY</title><link>https://www.myfxbook.com/forex-economic-calendar/greece/retail-sales-yoy</link>
    <pubDate>Thu, 31 Dec 2026 10:00 GMT</pubDate><description>${escaped}</description></item></channel></rss>`;
  assert.deepEqual(parseCalendar(xml), [{
    title: 'Retail Sales YoY', time: '2026-12-31T10:00:00.000Z', country: 'greece', impact: 'high', previous: '8.0%', consensus: '7.2%', actual: '4.8%',
  }]);
});

test('knows currencies and surprises', async () => {
  const { countryInfo, surprise } = await import('../src/lib/calendar.ts');
  assert.equal(countryInfo('greece').currency, 'EUR');
  assert.equal(countryInfo('united-states').flag, '🇺🇸');
  assert.equal(countryInfo('nowhere').currency, '');
  assert.equal(surprise('4.8%', '7.2%'), 'below');
  assert.equal(surprise('', '7.2%'), '');
});
