import { useEffect, useState } from 'react';
import { duration, hhmm, sessionStates } from '../lib/sessions';

/** The four forex sessions in the viewer's own time. `large` adds hours and a day timeline. */
export default function Sessions({ large = false }: { large?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { here, weekend, list } = sessionStates(now);
  const open = list.filter((s) => s.isOpen);
  const overlap = open.some((s) => s.name === 'London') && open.some((s) => s.name === 'New York');
  const summary = weekend ? 'Closed for the weekend'
    : overlap ? 'London and New York overlap: usually the busiest hours'
    : open.length ? `Open now: ${open.map((s) => s.name).join(' and ')}` : 'Between sessions';
  const when = (s: (typeof list)[number]) => (s.isOpen ? `closes in ${duration(s.minutes)}` : s.afterWeekend ? 'after the weekend' : `opens in ${duration(s.minutes)}`);

  return (
    <section aria-label="Market sessions" className={large ? 'rounded-xl border border-line bg-card p-4 shadow-card md:p-5' : 'rounded-xl border border-line p-3'}>
      <div className={large ? 'mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1' : 'mb-2'}>
        <h2 className={large ? 'text-sm font-semibold' : 'text-xs font-semibold'}>Market sessions</h2>
        {large ? <p className="text-sm text-muted">{summary} · your time {hhmm(here)}</p>
          : weekend && <p className="text-xs text-muted">{summary}</p>}
      </div>

      <ul className={large ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-2'}>
        {list.map((s) => large ? (
          <li key={s.name} className={`grid gap-3 rounded-xl border p-3 ${s.isOpen ? 'border-success/50 bg-success/8' : 'border-line'}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{s.name}</p>
                <p className="text-sm text-muted tabular-nums">{hhmm(s.start)} – {hhmm(s.end)}</p>
              </div>
              <p className="text-right">
                <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${s.isOpen ? 'bg-success/15 text-success' : 'bg-line text-muted'}`}>{s.isOpen ? 'Open' : 'Closed'}</span>
                <span className="mt-1 block text-xs text-muted">{when(s)}</span>
              </p>
            </div>
            <div className="relative h-2 rounded-full bg-line/60" aria-hidden>
              {[[s.start, Math.min(s.length, 24 - s.start)], [0, s.start + s.length - 24]].filter(([, width]) => width > 0).map(([left, width]) => (
                <span key={left} className={`absolute inset-y-0 rounded-full ${s.isOpen ? 'bg-success' : 'bg-muted/45'}`}
                  style={{ left: `${(left / 24) * 100}%`, width: `${(width / 24) * 100}%` }} />
              ))}
              <span className="absolute -inset-y-1 w-0.5 bg-text" style={{ left: `${(here / 24) * 100}%` }} />
            </div>
          </li>
        ) : (
          <li key={s.name} className="flex items-center gap-2 text-xs">
            <span aria-hidden className={`size-2 shrink-0 rounded-full ${s.isOpen ? 'bg-success' : 'bg-muted/45'}`} />
            <span className={s.isOpen ? 'font-medium' : 'text-muted'}>{s.name}<span className="sr-only">{s.isOpen ? ', open' : ', closed'}</span></span>
            <span className={`ml-auto tabular-nums ${s.isOpen ? 'text-success' : 'text-muted'}`}>{when(s)}</span>
          </li>
        ))}
      </ul>
      {large && <p className="mt-3 text-xs text-muted">Each bar is one day from 00:00 to 24:00; the dark line is now. Public holidays are not counted.</p>}
    </section>
  );
}
