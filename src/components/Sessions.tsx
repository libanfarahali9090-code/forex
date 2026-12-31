import { useEffect, useState } from 'react';

// Usual local trading hours. Public holidays are not taken into account.
const sessions = [
  { name: 'Sydney', zone: 'Australia/Sydney', open: 7, close: 16 },
  { name: 'Tokyo', zone: 'Asia/Tokyo', open: 9, close: 18 },
  { name: 'London', zone: 'Europe/London', open: 8, close: 17 },
  { name: 'New York', zone: 'America/New_York', open: 8, close: 17 },
];

function clock(date: Date, timeZone?: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return { day: get('weekday'), hour: Number(get('hour')) + Number(get('minute')) / 60 };
}

/** The four forex sessions on a 24 hour strip in the viewer's own time. */
export default function Sessions({ large = false }: { large?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const here = clock(now).hour;
  // The week runs from Sunday 17:00 to Friday 17:00, New York time.
  const ny = clock(now, 'America/New_York');
  const weekend = ny.day === 'Sat' || (ny.day === 'Fri' && ny.hour >= 17) || (ny.day === 'Sun' && ny.hour < 17);

  return (
    <section aria-label="Market sessions" className={large ? 'rounded-xl border border-line bg-card p-4 shadow-card md:p-5' : 'rounded-lg border border-line p-3'}>
      <h2 className={large ? 'mb-4 text-sm font-semibold' : 'mb-2 text-xs font-semibold'}>{weekend ? 'Market closed for the weekend' : 'Market sessions'}</h2>
      <ul className={large ? 'grid gap-4' : 'grid gap-1.5'}>
        {sessions.map(({ name, zone, open, close }) => {
          const there = clock(now, zone).hour;
          const isOpen = !weekend && there >= open && there < close;
          // Where the session starts on the viewer's clock.
          const start = (((open - there + here) % 24) + 24) % 24;
          const length = close - open;
          const bars = [[start, Math.min(length, 24 - start)], [0, start + length - 24]].filter(([, width]) => width > 0);
          return (
            <li key={name} className={`grid items-center gap-2 ${large ? 'grid-cols-[5.5rem_1fr] text-sm' : 'grid-cols-[4.25rem_1fr] text-xs'}`}>
              <span className={isOpen ? 'font-medium' : 'text-muted'}>
                {name}<span className="sr-only">{isOpen ? ', open' : ', closed'}</span>
              </span>
              <span className={`relative rounded-full bg-line/60 ${large ? 'h-2.5' : 'h-1.5'}`} aria-hidden>
                {bars.map(([left, width]) => (
                  <span key={left} className={`absolute inset-y-0 rounded-full ${isOpen ? 'bg-success' : 'bg-muted/45'}`}
                    style={{ left: `${(left / 24) * 100}%`, width: `${(width / 24) * 100}%` }} />
                ))}
                <span className="absolute -inset-y-1 w-px bg-text" style={{ left: `${(here / 24) * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
