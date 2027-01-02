// Pieces shared by the trader and admin dashboards.
import { ArrowRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth';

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
