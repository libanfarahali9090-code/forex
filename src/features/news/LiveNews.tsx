import { ExternalLink, Newspaper, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Empty, Spinner } from '../../components/ui';
import { TOPICS, topicsOf } from '../../lib/newsTopics';

type Story = { title: string; link: string; date: string; summary: string; image: string };

// Myfxbook's published widget, shown when the feed cannot be read.
const NEWS_WIDGET = 'https://widget.mfbcdn.net/widget/news.html';
const SOURCES = [
  ['Forex Factory calendar', 'https://www.forexfactory.com/calendar'],
  ['Myfxbook calendar', 'https://www.myfxbook.com/forex-economic-calendar'],
];

function ago(date: string) {
  if (!date) return '';
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(date)) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} d ago`;
}

function StoryCard({ story, lead }: { story: Story; lead: boolean }) {
  return (
    <a href={story.link} target="_blank" rel="noopener noreferrer"
      className={`flex gap-3 rounded-xl border border-line bg-card p-4 shadow-card hover:border-accent ${lead ? 'border-l-4 border-l-accent md:col-span-2' : ''}`}>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          {topicsOf(story.title).map((topic) => <span key={topic} className="rounded-full bg-accent/12 px-2 py-0.5 font-medium text-accent">{topic}</span>)}
          <span>{ago(story.date)}</span>
        </span>
        <span className={`mt-1.5 block font-semibold break-words ${lead ? 'text-lg' : 'text-sm'}`}>{story.title}</span>
        {story.summary && <span className="mt-1 line-clamp-2 text-sm text-muted">{story.summary}</span>}
      </span>
      {story.image && <img src={story.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }}
        className={`shrink-0 rounded-lg object-cover ${lead ? 'size-24 sm:h-28 sm:w-44' : 'size-16'}`} />}
    </a>
  );
}

export default function LiveNews() {
  const [stories, setStories] = useState<Story[]>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [topic, setTopic] = useState('All');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/news');
      const body = await response.json() as { items?: Story[] };
      if (!response.ok || !body.items) throw new Error('No news');
      setStories(body.items);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const term = query.trim().toLowerCase();
  const shown = (stories ?? []).filter((s) => (topic === 'All' || topicsOf(s.title).includes(topic))
    && `${s.title} ${s.summary}`.toLowerCase().includes(term));
  const count = (name: string) => (name === 'All' ? stories?.length ?? 0 : (stories ?? []).filter((s) => topicsOf(s.title).includes(name)).length);
  const button = 'inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm font-medium hover:border-accent md:h-9';

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        {SOURCES.map(([name, url]) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer" className={button}>
            {name} <ExternalLink className="size-4" aria-hidden />
          </a>
        ))}
      </div>

      {failed && !stories ? (
        <>
          <p className="text-sm text-muted">Filters are not available right now, so this is Myfxbook's own news box.</p>
          <iframe src={NEWS_WIDGET} title="Live forex news from Myfxbook"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
            className="h-[60dvh] min-h-96 w-full rounded-xl border border-line bg-white shadow-card" />
          <button type="button" onClick={load} disabled={loading} className={`${button} justify-center`}>Try again</button>
        </>
      ) : !stories ? <Spinner /> : (
        <>
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search news..." aria-label="Search news"
                className="h-11 w-full rounded-lg border border-line bg-card pr-3 pl-9 text-base md:h-9 md:text-sm" />
            </label>
            <button type="button" onClick={load} disabled={loading} aria-label="Refresh news" className={button}>
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            </button>
          </div>
          <div role="group" aria-label="Filter news" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {['All', ...TOPICS.map(([name]) => name)].map((name) => (
              <button key={name} type="button" aria-pressed={topic === name} onClick={() => setTopic(name)}
                className={`h-11 shrink-0 rounded-full border px-4 text-sm font-medium md:h-9 ${topic === name ? 'border-transparent bg-accent-btn text-on-accent' : 'border-line bg-card text-muted'}`}>
                {name} <span className="opacity-70">{count(name)}</span>
              </button>
            ))}
          </div>
          {shown.length === 0 ? <Empty>No news matches this filter.</Empty> : (
            <div className="grid gap-3 md:grid-cols-2">
              {shown.map((story, i) => <StoryCard key={story.link} story={story} lead={i === 0} />)}
            </div>
          )}
          {failed && <p role="status" className="text-sm text-danger">Could not refresh. These are the last headlines received.</p>}
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <Newspaper className="size-3.5 shrink-0" aria-hidden /> News from the Myfxbook.com feed, for information only.
          </p>
        </>
      )}
    </div>
  );
}
