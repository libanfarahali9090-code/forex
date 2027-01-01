// Pieces shared by the trader and admin dashboards.
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth';
import { tone } from '../features/records';
import { maxDrawdown, type Stats, type StatRow } from '../lib/stats';
import { eyebrow, signed } from './tradeViews';

const primary = 'inline-flex h-11 items-center justify-center gap-2 rounded-md border border-transparent bg-accent-btn px-4 text-sm font-medium text-on-accent hover:brightness-110 md:h-9';
const secondary = 'inline-flex h-11 items-center justify-center gap-2 rounded-md border border-line bg-card px-4 text-sm font-medium hover:bg-bg-2 md:h-9';

/** Greeting and today's date, by the viewer's own time zone, with the page's main actions. */
export function DashboardHeader({ actions }: { actions: { to: string; label: string; icon: ReactNode }[] }) {
  const { full_name, timezone, role } = useAuth().profile!;
  const format = (options: Intl.DateTimeFormatOptions) => {
    try { return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timezone }).format(new Date()); }
    catch { return new Intl.DateTimeFormat('en-GB', options).format(new Date()); }
  };
  const hour = Number(format({ hour: 'numeric', hourCycle: 'h23' }));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const name = full_name?.trim().split(/\s+/)[0];
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm text-muted">{role === 'admin' && 'Admin dashboard · '}{format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <h1 className="text-2xl font-semibold tracking-tight break-words">{greeting}{name ? `, ${name}` : ''}</h1>
      </div>
      <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
        {actions.map((a, i) => (
          <Link key={a.to} to={a.to} className={i === 0 ? primary : secondary}>{a.icon}{a.label}</Link>
        ))}
      </div>
    </header>
  );
}

/** A card with its title, a short note and an optional link in the top corner. */
export function Panel({ title, note, link, children, className = '' }: {
  title: string; note?: string; link?: { to: string; label: string }; children: ReactNode; className?: string;
}) {
  return (
    <section aria-label={title} className={`flex min-w-0 flex-col rounded-xl border border-line bg-card shadow-card ${className}`}>
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 md:px-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {note && <p className="text-xs text-muted">{note}</p>}
        </div>
        {link && (
          <Link to={link.to} className="tap -my-1 flex shrink-0 items-center gap-1 py-1 text-xs font-medium text-accent">
            {link.label}<ArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      <div className="flex-1 p-4 md:px-5">{children}</div>
    </section>
  );
}

/** The period's headline figures as a row of tiles, with the net result leading. */
export function Figures({ stats, rows }: { stats: Stats; rows: StatRow[] }) {
  const drawdown = maxDrawdown(rows);
  const tiles: [string, string, string][] = [
    ['Win rate', stats.winRate === null ? '—' : `${stats.winRate}%`, `${stats.wins} of ${stats.wins + stats.losses + stats.breakeven} closed`],
    ['Average', signed(stats.averageR), 'per closed record'],
    ['Profit factor', stats.profitFactor === null ? '—' : String(stats.profitFactor), 'gains ÷ losses'],
    ['Largest drawdown', `${drawdown}R`, 'from a peak'],
  ];
  const tile = 'min-w-0 rounded-xl border border-line bg-card p-4 shadow-card';
  return (
    <section aria-label="Results" className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-6">
      <div className={`col-span-2 ${tile}`}>
        <p className={eyebrow}>Net result</p>
        <p className={`text-3xl font-semibold tracking-tight tabular-nums ${tone(stats.netR)}`}>{signed(stats.netR)}</p>
        <p className="text-xs text-muted">{stats.total} record{stats.total === 1 ? '' : 's'} · {stats.wins} won, {stats.losses} lost, {stats.breakeven} even</p>
      </div>
      {tiles.map(([label, value, note]) => (
        <dl key={label} className={tile}>
          <dt className={eyebrow}>{label}</dt>
          <dd className="truncate text-2xl font-semibold tabular-nums">{value}</dd>
          <dd className="truncate text-xs text-muted">{note}</dd>
        </dl>
      ))}
    </section>
  );
}
