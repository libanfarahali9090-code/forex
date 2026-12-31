import { CalendarDays, Check, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Empty, Spinner } from '../../components/ui';
import { countryInfo, surprise } from '../../lib/calendar';
import { useAuth } from '../auth';

type Release = { title: string; time: string; country: string; impact: 'high' | 'medium' | 'low' | 'none'; previous: string; consensus: string; actual: string };

const FULL = 'https://www.myfxbook.com/forex-economic-calendar';
const IMPACTS = ['all', 'high', 'medium', 'low'] as const;
// The currencies most traders follow are always in reach; the rest sit behind "More".
const MAJORS = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY'];
const stripe = { high: 'border-l-danger', medium: 'border-l-warn', low: 'border-l-info', none: 'border-l-line' };
const tag = { high: 'bg-danger/12 text-danger', medium: 'bg-warn/15 text-warn', low: 'bg-info/12 text-info', none: 'bg-line text-muted' };

function until(ms: number) {
  const minutes = Math.ceil(ms / 60000);
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function saved() {
  try { return IMPACTS.find((i) => i === localStorage.getItem('calendar-impact')) ?? 'all'; } catch { return 'all'; }
}

function savedCurrencies(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('calendar-currencies') ?? '[]');
    return Array.isArray(value) ? value.filter((c) => typeof c === 'string') : [];
  } catch { return []; }
}

export default function CalendarView() {
  const { timezone } = useAuth().profile!;
  const [events, setEvents] = useState<Release[]>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [impact, setImpact] = useState(saved);
  const [picked, setPicked] = useState(savedCurrencies);
  const [now, setNow] = useState(Date.now);
  const [more, setMore] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/calendar');
      const body = await response.json() as { events?: Release[] };
      if (!response.ok || !body.events) throw new Error('No calendar');
      setEvents(body.events);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  }, []);

  // New figures and the countdown both move on their own.
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { setNow(Date.now()); if (!document.hidden) void load(); }, 60000);
    return () => window.clearInterval(timer);
  }, [load]);

  const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: timezone });
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: timezone });
  const shown = (events ?? []).filter((e) => (impact === 'all' || e.impact === impact)
    && (!picked.length || picked.includes(countryInfo(e.country).currency)));
  const next = shown.find((e) => Date.parse(e.time) > now);
  // A chosen currency stays listed even on a day without its events, so it can be switched off.
  const present = new Set([...(events ?? []).map((e) => countryInfo(e.country).currency).filter(Boolean), ...picked]);
  const majors = MAJORS.filter((c) => present.has(c));
  const others = [...present].filter((c) => !MAJORS.includes(c)).sort();
  const currencies = [...majors, ...others.filter((c) => more || picked.includes(c))];
  const hidden = others.filter((c) => !picked.includes(c)).length;
  const pick = (list: string[]) => {
    setPicked(list);
    try { localStorage.setItem('calendar-currencies', JSON.stringify(list)); } catch { /* preference only */ }
  };
  const chip = (on: boolean) => `h-10 rounded-lg border text-sm font-medium sm:min-w-16 sm:px-3 md:h-9 ${on ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted hover:text-text'}`;
  const icon = 'flex size-10 shrink-0 items-center justify-center rounded-lg border border-line text-muted hover:text-text md:size-9';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {events && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-accent-btn p-4 text-on-accent shadow-card">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wider uppercase opacity-80">{next ? 'Next release' : 'Today'}</p>
            <p className="mt-1 line-clamp-2 font-semibold">{next ? next.title : shown.length ? 'All releases are out' : 'No matching releases'}</p>
            <p className="text-sm opacity-90">{next ? `${clock.format(Date.parse(next.time))} · ${countryInfo(next.country).currency || countryInfo(next.country).name}` : `${shown.length} ${shown.length === 1 ? 'event' : 'events'}`}</p>
          </div>
          {next && (
            <p className="shrink-0 text-right">
              <span className="block text-xs opacity-80">in</span>
              <span className="text-2xl font-semibold tabular-nums">{until(Date.parse(next.time) - now)}</span>
            </p>
          )}
        </div>
      )}

      <div className="grid gap-3 rounded-xl border border-line bg-card p-3 shadow-card">
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-bg p-1" role="group" aria-label="Impact">
          {IMPACTS.map((i) => (
            <button key={i} type="button" aria-pressed={impact === i}
              onClick={() => { setImpact(i); try { localStorage.setItem('calendar-impact', i); } catch { /* preference only */ } }}
              className={`h-10 rounded-md text-sm font-medium capitalize md:h-8 ${impact === i ? 'bg-card text-text shadow-card' : 'text-muted hover:text-text'}`}>
              {i}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-5 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Currencies">
          <button type="button" aria-pressed={!picked.length} onClick={() => pick([])} className={chip(!picked.length)}>All</button>
          {currencies.map((c) => (
            <button key={c} type="button" aria-pressed={picked.includes(c)} className={chip(picked.includes(c))}
              onClick={() => pick(picked.includes(c) ? picked.filter((p) => p !== c) : [...picked, c])}>
              {c}
            </button>
          ))}
          {hidden > 0 && (
            <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="col-span-2 h-10 rounded-lg text-sm font-medium whitespace-nowrap text-accent sm:px-3 md:h-9">
              {more ? 'Less' : `+${hidden} more`}
            </button>
          )}
        </div>
      </div>

      {!events ? (failed ? (
        <div className="rounded-xl border border-line bg-card p-4 text-sm">
          <p>The calendar could not be loaded.</p>
          <button type="button" onClick={load} className="mt-2 py-2 font-medium text-accent">Try again</button>
        </div>
      ) : <Spinner />) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
          <div className="flex items-center gap-2 border-b border-line p-3">
            <div className="mr-auto min-w-0">
              <h2 className="truncate text-sm font-semibold">{day.format(shown[0] ? Date.parse(shown[0].time) : now)}</h2>
              <p className="text-xs text-muted">{shown.length} {shown.length === 1 ? 'event' : 'events'}</p>
            </div>
            <button type="button" onClick={load} disabled={loading} aria-label="Refresh calendar" className={icon}>
              <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            </button>
            <a href={FULL} target="_blank" rel="noopener noreferrer" aria-label="Other days on Myfxbook" title="Other days on Myfxbook" className={icon}>
              <CalendarDays className="size-4" aria-hidden />
            </a>
          </div>
          {shown.length === 0 && <div className="p-4"><Empty>No events match this filter today.</Empty></div>}
          <ul className="divide-y divide-line">
            {shown.map((e, i) => {
              const at = Date.parse(e.time);
              const date = day.format(at);
              const country = countryInfo(e.country);
              const result = surprise(e.actual, e.consensus);
              return (
                <li key={`${e.time}${e.country}${e.title}`}>
                  {i > 0 && day.format(Date.parse(shown[i - 1].time)) !== date && <h2 className="bg-bg px-3 py-2 text-sm font-semibold">{date}</h2>}
                  {e === next && (
                    <div className="flex items-center gap-2 px-3 pt-2 text-xs font-semibold tracking-wider text-warn uppercase">
                      Next<span aria-hidden className="h-px flex-1 bg-warn/60" />
                    </div>
                  )}
                  <article className={`grid gap-2 border-l-4 py-3 pr-3 pl-3 ${stripe[e.impact]}`}>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-sm font-semibold tabular-nums">{clock.format(at)}</span>
                      <span className="text-base leading-none" role="img" aria-label={country.name}>{country.flag}</span>
                      <span className="font-medium text-muted">{country.currency}</span>
                      <span className={`rounded-full px-2 py-0.5 font-medium capitalize ${tag[e.impact]}`}>{e.impact === 'none' ? 'No impact' : e.impact}</span>
                      <span className="ml-auto flex items-center gap-1 text-muted">
                        {at <= now ? <><Check className="size-3.5 text-success" aria-hidden />{e.actual ? 'Released' : 'Passed'}</> : `in ${until(at - now)}`}
                      </span>
                    </div>
                    <p className="text-sm font-medium break-words">{e.title}</p>
                    <dl className="grid grid-cols-3 divide-x divide-line rounded-lg bg-bg py-2 text-center tabular-nums sm:max-w-md">
                      {([['Actual', e.actual, result === 'above' ? 'text-success' : result === 'below' ? 'text-danger' : ''],
                        ['Forecast', e.consensus, ''], ['Previous', e.previous, '']] as const).map(([label, value, tone]) => (
                        <div key={label} className="min-w-0 px-1">
                          <dt className="text-xs text-muted">{label}</dt>
                          <dd className={`truncate text-sm font-semibold ${value ? tone : 'text-muted'}`}>{value || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {failed && events && <p role="status" className="text-sm text-danger">Could not refresh. These are the last figures received.</p>}
      <p className="text-xs text-muted">Today's releases from the Myfxbook.com feed, in your time zone. Green or red means above or below the forecast. Figures can be delayed, so check before trading.</p>
    </div>
  );
}
