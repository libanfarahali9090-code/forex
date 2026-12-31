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
