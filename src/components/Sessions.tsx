import { Moon, Sun, Sunrise, Sunset, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { duration, hhmm, reopensIn, sessionStates } from '../lib/sessions';

// One colour and picture for each city, in the order the trading day reaches them.
const LOOK = {
  Sydney: { icon: Sunrise, tint: 'bg-info/15 text-info', bar: 'bg-info' },
  Tokyo: { icon: Sun, tint: 'bg-danger/15 text-danger', bar: 'bg-danger' },
  London: { icon: Sunset, tint: 'bg-accent/15 text-accent', bar: 'bg-accent' },
  'New York': { icon: Moon, tint: 'bg-warn/15 text-warn', bar: 'bg-warn' },
};

/** The four forex sessions in the viewer's own time, each as a strip of the day with a line for now. */
export default function Sessions() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { here, weekend, list } = sessionStates(now);
  const open = list.filter((s) => s.isOpen);
  const overlap = open.some((s) => s.name === 'London') && open.some((s) => s.name === 'New York');

  return (
    <section aria-label="Market sessions" className="@container rounded-xl border border-line bg-card p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Market sessions</h2>
        <p className="rounded-full bg-bg px-3 py-1 text-xs font-semibold tabular-nums">{hhmm(here)}</p>
      </div>

      {weekend ? (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-warn/12 px-3 py-2 text-sm text-warn">
          <Moon className="size-4 shrink-0" aria-hidden />
          <span className="font-semibold">Weekend</span>
          <span className="ml-auto tabular-nums">opens in {duration(reopensIn(now))}</span>
        </p>
      ) : overlap && (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-success/12 px-3 py-2 text-sm font-semibold text-success">
          <Zap className="size-4 shrink-0" aria-hidden />Busiest hours now
        </p>
      )}

      <ul className="grid gap-x-6 gap-y-3 @2xl:grid-cols-2">
        {list.map((s) => {
          const { icon: Icon, tint, bar } = LOOK[s.name as keyof typeof LOOK];
          return (
            <li key={s.name} className="flex min-w-0 items-center gap-3">
              <span aria-hidden className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${s.isOpen ? tint : 'bg-bg text-muted'}`}><Icon className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2 text-sm">
                  <span className="font-semibold whitespace-nowrap">{s.name}</span>
                  <span className="text-xs whitespace-nowrap text-muted tabular-nums">{hhmm(s.start)}–{hhmm(s.end)}</span>
                  <span className="sr-only">{s.isOpen ? 'open' : 'closed'}</span>
                  {!weekend && (
                    <span className={`ml-auto shrink-0 text-xs whitespace-nowrap tabular-nums ${s.isOpen ? 'font-semibold text-success' : 'text-muted'}`}>
                      {s.isOpen ? `${duration(s.minutes)} left` : s.afterWeekend ? 'after weekend' : `in ${duration(s.minutes)}`}
                    </span>
                  )}
                </p>
                <div aria-hidden className="relative mt-2 h-2 rounded-full bg-line/60">
                  {[[s.start, Math.min(s.length, 24 - s.start)], [0, s.start + s.length - 24]].filter(([, width]) => width > 0).map(([left, width]) => (
                    <span key={left} className={`absolute inset-y-0 rounded-full ${bar} ${s.isOpen ? '' : 'opacity-35'}`}
                      style={{ left: `${(left / 24) * 100}%`, width: `${(width / 24) * 100}%` }} />
                  ))}
                  <span className="absolute -inset-y-1 w-0.5 rounded-full bg-text" style={{ left: `${(here / 24) * 100}%` }} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
