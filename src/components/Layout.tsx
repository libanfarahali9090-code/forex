import { ChartCandlestick, FlaskConical, Newspaper, LayoutDashboard, LogOut, Menu, NotebookPen, PanelLeftClose, PanelLeftOpen, Settings, User, Users, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth';

// Later phases add their entries here once the pages work.
const groups = [
  { title: 'Workspace', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/journal', label: 'Trading Journal', icon: NotebookPen },
    { to: '/backtest', label: 'Backtesting Laboratory', icon: FlaskConical },
  ] },
  { title: 'Research', items: [
    { to: '/news', label: 'News & Economic Calendar', icon: Newspaper },
    { to: '/analysis', label: 'Market Analysis', icon: ChartCandlestick },
  ] },
  {
    title: 'Account',
    items: [
      { to: '/profile', label: 'Profile', icon: User },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
  { title: 'Admin', adminOnly: true, items: [{ to: '/admin/traders', label: 'Trader Management', icon: Users }] },
];

function readCollapsed() {
  try { return localStorage.getItem('sidebar') === 'collapsed'; } catch { return false; }
}

function Nav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { profile, signOut } = useAuth();
  const item = 'flex h-11 items-center gap-3 rounded-md px-3 text-sm md:h-9';
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-5 overflow-y-auto p-3">
      {groups.filter((g) => !g.adminOnly || profile?.role === 'admin').map((group) => (
        <div key={group.title}>
          <p className={`mb-1 px-3 text-xs font-medium uppercase tracking-wider text-muted ${collapsed ? 'sr-only' : ''}`}>{group.title}</p>
          {group.items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to} to={to} end={to === '/'} onClick={onNavigate} title={label}
              className={({ isActive }) => `${item} ${isActive ? 'bg-card font-medium text-accent' : 'text-muted hover:text-text'}`}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className={collapsed ? 'sr-only' : ''}>{label}</span>
            </NavLink>
          ))}
        </div>
      ))}
      <button type="button" onClick={signOut} title="Sign out" className={`${item} mt-auto text-muted hover:text-text`}>
        <LogOut className="size-4 shrink-0" aria-hidden />
        <span className={collapsed ? 'sr-only' : ''}>Sign out</span>
      </button>
    </nav>
  );
}

const Brand = () => (
  <span className="text-sm font-bold tracking-widest">FOREX <span className="text-accent">COMMAND</span></span>
);

export default function Layout() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { profile } = useAuth();

  function toggle() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('sidebar', collapsed ? 'open' : 'collapsed'); } catch { /* preference only */ }
  }

  const icon = 'flex size-11 items-center justify-center rounded-md text-muted hover:text-text md:size-9';
  return (
    <div className="flex min-h-dvh">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-bg-2 md:flex ${collapsed ? 'w-16' : 'w-16 lg:w-60'}`}>
        <div className="flex h-14 items-center justify-center gap-2 border-b border-line px-3 lg:justify-between">
          {!collapsed && <span className="hidden lg:inline"><Brand /></span>}
          <button type="button" onClick={toggle} className={`${icon} hidden lg:flex`} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
          <span className="text-sm font-bold text-accent lg:hidden" aria-hidden>FC</span>
        </div>
        {/* Tablets always get the compact rail. */}
        <div className="hidden min-h-0 flex-1 flex-col lg:flex"><Nav collapsed={collapsed} /></div>
        <div className="flex min-h-0 flex-1 flex-col lg:hidden"><Nav collapsed /></div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-20 md:hidden">
          <button type="button" className="absolute inset-0 bg-black/60" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line bg-bg-2">
            <div className="flex h-14 items-center justify-between border-b border-line pr-2 pl-4">
              <Brand />
              <button type="button" className={icon} aria-label="Close menu" onClick={() => setOpen(false)}><X className="size-5" /></button>
            </div>
            <Nav onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-line bg-bg-2 px-3 md:px-6">
          <button type="button" className={`${icon} md:hidden`} aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
            <Menu className="size-5" />
          </button>
          <span className="md:hidden"><Brand /></span>
          <span className="ml-auto hidden truncate text-sm text-muted md:inline">{profile?.full_name || profile?.email}</span>
          <span className="w-11 md:hidden" />
        </header>
        <main key={pathname} className="mx-auto max-w-6xl p-4 md:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
