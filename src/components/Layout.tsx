import { BookHeart, BookOpen, ChartCandlestick, Ellipsis, FlaskConical, LayoutDashboard, LogOut, Newspaper, NotebookPen, PanelLeftClose, PanelLeftOpen, Plus, Settings, User, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth';
import Sessions from './Sessions';

// Later phases add their entries here once the pages work.
const workspace = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/journal', label: 'Journal', icon: NotebookPen },
  { to: '/backtest', label: 'Backtesting', icon: FlaskConical },
];
const research = [
  { to: '/news', label: 'News', icon: Newspaper },
  { to: '/analysis', label: 'Analysis', icon: ChartCandlestick },
  { to: '/library', label: 'Library', icon: BookOpen },
];
const personal = [{ to: '/personal', label: 'Personal journal', icon: BookHeart }];
const account = [
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];
const admin = [{ to: '/admin/traders', label: 'Traders', icon: Users }];

function readCollapsed() {
  try { return localStorage.getItem('sidebar') === 'collapsed'; } catch { return false; }
}

/** `rail` hides labels: 'always' when collapsed, otherwise only below the lg breakpoint. */
type Rail = 'always' | 'tablet' | 'never';
const label: Record<Rail, string> = { always: 'sr-only', tablet: 'sr-only lg:not-sr-only', never: '' };
const centre: Record<Rail, string> = { always: 'justify-center', tablet: 'justify-center lg:justify-start', never: '' };

const row = 'relative flex h-11 w-full items-center gap-3 rounded-md px-3 text-sm transition-colors';
const idle = 'text-muted hover:bg-card hover:text-text';
const active = 'bg-accent-btn font-medium text-on-accent';

function Items({ items, rail, onNavigate }: { items: typeof workspace; rail: Rail; onNavigate?: () => void }) {
  return items.map(({ to, label: text, icon: Icon }) => (
    <NavLink
      key={to} to={to} end={to === '/'} onClick={onNavigate} title={text}
      className={({ isActive }) => `${row} ${centre[rail]} ${isActive ? active : idle}`}
    >
      {({ isActive }) => (
        <>
          <Icon className={`size-4.5 shrink-0 ${isActive ? 'text-on-accent' : ''}`} aria-hidden />
          <span className={label[rail]}>{text}</span>
        </>
      )}
    </NavLink>
  ));
}

/** Account links, admin links and sign out. Shared by the sidebar and the phone menu. */
function AccountBlock({ rail, onNavigate }: { rail: Rail; onNavigate?: () => void }) {
  const { profile, signOut } = useAuth();
  const name = profile?.full_name || profile?.email || '';
  return (
    <div className="grid gap-1 border-t border-line pt-3">
      {profile?.role === 'admin' && <Items items={admin} rail={rail} onNavigate={onNavigate} />}
      <Items items={account} rail={rail} onNavigate={onNavigate} />
      <div className={`mt-2 flex items-center gap-2 ${rail === 'never' ? '' : rail === 'always' ? 'flex-col' : 'flex-col lg:flex-row'}`}>
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-btn text-sm font-semibold text-on-accent">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className={`min-w-0 flex-1 ${label[rail]}`}>
          <span className="block truncate text-sm font-medium">{name}</span>
          <span className="block text-xs text-muted capitalize">{profile?.role}</span>
        </span>
        <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out"
          className={`flex size-11 shrink-0 items-center justify-center rounded-md ${idle}`}>
          <LogOut className="size-4.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** Phone menu, opened from the bottom bar. A native dialog keeps focus inside and closes on Escape. */
function MoreSheet({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog
      ref={ref} aria-label="More" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="mb-0 w-full max-w-none rounded-t-2xl border-t border-line bg-bg-2 p-0 md:hidden"
    >
      <div className="grid max-h-[85dvh] gap-3 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">More</h2>
          <button type="button" onClick={onClose} aria-label="Close menu" className={`flex size-11 items-center justify-center rounded-md ${idle}`}>
            <X className="size-5" />
          </button>
        </div>
        <nav aria-label="Research" className="grid gap-1"><Items items={research} rail="never" onNavigate={onClose} /></nav>
        <nav aria-label="Personal" className="grid gap-1 border-t border-line pt-3"><Items items={personal} rail="never" onNavigate={onClose} /></nav>
        <Sessions />
        <AccountBlock rail="never" onNavigate={onClose} />
      </div>
    </dialog>
  );
}

const Brand = () => (
  <span className="text-sm font-bold tracking-widest">FOREX <span className="text-accent">COMMAND</span></span>
);

function TabBar({ more, onMore }: { more: boolean; onMore: () => void }) {
  const { pathname } = useLocation();
  const tab = 'flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem]';
  const inMore = [...research, ...personal, ...account, ...admin].some((i) => pathname.startsWith(i.to));
  const link = ({ to, label: text, icon: Icon }: (typeof workspace)[number]) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `${tab} ${isActive ? 'font-medium text-accent' : 'text-muted'}`}>
      <Icon className="size-5" aria-hidden />
      {text}
    </NavLink>
  );
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-bg-2 pb-[env(safe-area-inset-bottom)] md:hidden">
      {workspace.slice(0, 2).map(link)}
      <Link to="/journal/new" aria-label="New trade" className="flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent-btn text-on-accent">
          <Plus className="size-6" aria-hidden />
        </span>
      </Link>
      {workspace.slice(2).map(link)}
      <button type="button" onClick={onMore} aria-haspopup="dialog" aria-expanded={more} className={`${tab} ${inMore ? 'font-medium text-accent' : 'text-muted'}`}>
        <Ellipsis className="size-5" aria-hidden />
        More
      </button>
    </nav>
  );
}

export default function Layout() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [more, setMore] = useState(false);
  const { pathname } = useLocation();
  // Tablets always get the compact rail.
  const rail: Rail = collapsed ? 'always' : 'tablet';

  function toggle() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('sidebar', collapsed ? 'open' : 'collapsed'); } catch { /* preference only */ }
  }

  return (
    <div className="flex min-h-dvh">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-bg-2 md:flex ${collapsed ? 'w-18' : 'w-18 lg:w-64'}`}>
        <div className={`flex h-16 shrink-0 items-center justify-center px-3 ${collapsed ? '' : 'lg:justify-between lg:pl-4'}`}>
          {!collapsed && <span className="hidden lg:inline"><Brand /></span>}
          <span className="text-sm font-bold text-accent lg:hidden" aria-hidden>FC</span>
          <button type="button" onClick={toggle} className={`hidden size-9 items-center justify-center rounded-md lg:flex ${idle}`} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
          <Link to="/journal/new" title="New trade" className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-md bg-accent-btn text-sm font-medium text-on-accent hover:brightness-110">
            <Plus className="size-4.5" aria-hidden />
            <span className={label[rail]}>New trade</span>
          </Link>
          <nav aria-label="Main" className="grid gap-1">
            <Items items={workspace} rail={rail} />
            <div className="my-2 border-t border-line" />
            <Items items={research} rail={rail} />
            <div className="my-2 border-t border-line" />
            <Items items={personal} rail={rail} />
          </nav>
          <div className="mt-auto grid gap-3">
            {!collapsed && <div className="hidden lg:block"><Sessions /></div>}
            <AccountBlock rail={rail} />
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center justify-center border-b border-line bg-bg-2 md:hidden"><Brand /></header>
        <main key={pathname} className="mx-auto max-w-6xl p-4 pb-24 md:p-6"><Outlet /></main>
      </div>

      <TabBar more={more} onMore={() => setMore(true)} />
      {more && <MoreSheet onClose={() => setMore(false)} />}
    </div>
  );
}
