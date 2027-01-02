// Usual local trading hours. Public holidays are not taken into account.
const SESSIONS = [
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

/** The week runs from Sunday 17:00 to Friday 17:00, New York time. */
function isWeekend(date: Date) {
  const ny = clock(date, 'America/New_York');
  return ny.day === 'Sat' || (ny.day === 'Fri' && ny.hour >= 17) || (ny.day === 'Sun' && ny.hour < 17);
}

const later = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60000);

/**
 * The four sessions as the viewer sees them. `start` and `end` are hours on the viewer's clock,
 * `minutes` is the time until the session closes or opens.
 */
export function sessionStates(now: Date, viewerZone?: string) {
  const here = clock(now, viewerZone).hour;
  const weekend = isWeekend(now);
  const list = SESSIONS.map(({ name, zone, open, close }) => {
    const there = clock(now, zone).hour;
    const isOpen = !weekend && there >= open && there < close;
    const start = (((open - there + here) % 24) + 24) % 24;
    const minutes = Math.round((isOpen ? close - there : (open - there + 24) % 24) * 60);
    // An opening that falls in the weekend does not happen.
    const afterWeekend = !isOpen && (weekend || isWeekend(later(now, minutes)));
    return { name, isOpen, minutes, afterWeekend, start, end: (start + close - open) % 24, length: close - open };
  });
  return { here, weekend, list };
}

export function hhmm(hour: number) {
  const total = Math.round(hour * 60) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

/** Minutes until the market week starts again, to the nearest quarter hour. Zero when it is already open. */
export function reopensIn(now: Date) {
  if (!isWeekend(now)) return 0;
  const quarter = 15 * 60000;
  let next = Math.ceil(now.getTime() / quarter) * quarter;
  while (isWeekend(new Date(next))) next += quarter;
  return Math.round((next - now.getTime()) / 60000);
}
