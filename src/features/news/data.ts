export type NewsEvent = {
  id: string;
  owner_id: string;
  is_shared: boolean;
  title: string;
  currency: string;
  category_id: string | null;
  published_on: string;
  importance: 'low' | 'medium' | 'high';
  previous: string | null;
  forecast: string | null;
  actual: string | null;
  source: string | null;
  source_url: string | null;
  categories?: { name: string } | null;
};

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY'];

/** How far the entry can be trusted. A forecast is never presented as a published figure. */
export function evidence(e: Pick<NewsEvent, 'actual' | 'source_url'>) {
  if (!e.actual) return { label: 'Expected only', tone: 'text-muted', help: 'No published figure recorded yet.' };
  if (e.source_url) return { label: 'Published, source linked', tone: 'text-success', help: 'An actual figure with a link you can check.' };
  return { label: 'No source link', tone: 'text-danger', help: 'An actual figure is recorded without a link to verify it.' };
}
