import { Check, ExternalLink, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Empty, Spinner } from '../../components/ui';
import { countryInfo, surprise } from '../../lib/calendar';
import { useAuth } from '../auth';

type Release = { title: string; time: string; country: string; impact: 'high' | 'medium' | 'low' | 'none'; previous: string; consensus: string; actual: string };

const FULL = 'https://www.myfxbook.com/forex-economic-calendar';
const IMPACTS = ['all', 'high', 'medium', 'low'] as const;
const badge = { high: 'bg-danger/15 text-danger', medium: 'bg-warn/15 text-warn', low: 'bg-info/15 text-info', none: 'bg-line text-muted' };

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
  const currencies = [...new Set([...(events ?? []).map((e) => countryInfo(e.country).currency).filter(Boolean), ...picked])].sort();
  const pick = (list: string[]) => {
    setPicked(list);
    try { localStorage.setItem('calendar-currencies', JSON.stringify(list)); } catch { /* preference only */ }
  };
  const chip = (on: boolean) => `h-11 min-w-14 rounded-lg border px-3 text-sm font-medium md:h-9 ${on ? 'border-transparent bg-accent-btn text-on-accent' : 'border-line bg-card text-muted hover:text-text'}`;
  const control = 'h-11 rounded-lg border border-line bg-card px-3 text-sm font-medium md:h-9';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex gap-1 rounded-xl border border-line bg-card p-1" role="group" aria-label="Impact">
        {IMPACTS.map((i) => (
          <button key={i} type="button" aria-pressed={impact === i}
            onClick={() => { setImpact(i); try { localStorage.setItem('calendar-impact', i); } catch { /* preference only */ } }}
            className={`h-11 flex-1 rounded-lg text-sm font-medium capitalize md:h-9 ${impact === i ? 'bg-accent-btn text-on-accent' : 'text-muted hover:text-text'}`}>
            {i}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Currencies">
        <button type="button" aria-pressed={!picked.length} onClick={() => pick([])} className={chip(!picked.length)}>All</button>
        {currencies.map((c) => (
          <button key={c} type="button" aria-pressed={picked.includes(c)} className={chip(picked.includes(c))}
            onClick={() => pick(picked.includes(c) ? picked.filter((p) => p !== c) : [...picked, c])}>
            {c}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={load} disabled={loading} aria-label="Refresh calendar" className={control}>
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
        </button>
        <a href={FULL} target="_blank" rel="noopener noreferrer" className={`${control} ml-auto inline-flex items-center gap-2`}>
          Other days <ExternalLink className="size-4" aria-hidden />
        </a>
      </div>

      {!events ? (failed ? (
        <div className="rounded-xl border border-line bg-card p-4 text-sm">
          <p>The calendar could not be loaded.</p>
          <button type="button" onClick={load} className="mt-2 py-2 font-medium text-accent">Try again</button>
        </div>
      ) : <Spinner />) : (
        <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
          {shown.length === 0 && <div className="p-4"><Empty>No events match this filter today.</Empty></div>}
          <ul>
            {shown.map((e, i) => {
              const at = Date.parse(e.time);
              const date = day.format(at);
              const country = countryInfo(e.country);
              const result = surprise(e.actual, e.consensus);
              return (
                <li key={`${e.time}${e.country}${e.title}`}>
                  {(i === 0 || day.format(Date.parse(shown[i - 1].time)) !== date) && <h2 className="bg-bg px-3 py-2 text-center text-sm font-medium">{date}</h2>}
                  {e === next && (
                    <div className="relative border-t-2 border-warn">
                      <span className="absolute left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-md bg-warn px-2 py-0.5 text-xs font-semibold text-bg">Next</span>
                    </div>
                  )}
                  <div className="grid grid-cols-[3.75rem_minmax(0,1fr)_2rem] gap-x-2 border-b border-dashed border-line px-3 py-3">
                    <div className="grid content-start justify-items-center gap-2">
                      <span className="flex items-center gap-0.5 text-sm tabular-nums">
                        {at <= now && <Check className="size-3 text-success" aria-label="Past" />}{clock.format(at)}
                      </span>
                      <span className={`w-full rounded-md py-1 text-center text-xs font-medium capitalize ${badge[e.impact]}`}>{e.impact === 'none' ? '—' : e.impact === 'medium' ? 'Med' : e.impact}</span>
                    </div>
                    <div className="grid content-between gap-2">
                      <p className="text-sm font-medium break-words">{e.title}</p>
                      <dl className="flex flex-wrap justify-between gap-x-2 text-sm tabular-nums sm:justify-start sm:gap-x-8">
                        {([['Act.', e.actual || (at > now ? until(at - now) : '—'), e.actual && result ? (result === 'above' ? 'text-success' : 'text-danger') : ''],
                          ['Cons.', e.consensus || '—', ''], ['Prev.', e.previous || '—', '']] as const).map(([label, value, tone]) => (
                          <div key={label} className="grid sm:flex sm:items-baseline sm:gap-x-1">
                            <dt className="text-xs text-muted">{label}</dt>
                            <dd className={tone}>{value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    <div className="grid content-between justify-items-center">
                      <span className="text-2xl leading-none" role="img" aria-label={country.name}>{country.flag}</span>
                      <span className="text-xs text-muted">{country.currency}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {failed && events && <p role="status" className="text-sm text-danger">Could not refresh. These are the last figures received.</p>}
      <p className="text-xs text-muted">Today's releases from the Myfxbook.com feed, in your time zone. Figures can be delayed, so check before trading.</p>
    </div>
  );
}
