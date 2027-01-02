import { Calculator, ChevronLeft, ChevronRight, Menu, Search, Activity, BookHeart, BookOpen, ChartColumn, FolderCog, SlidersHorizontal, Target, ChartCandlestick, Ellipsis, FlaskConical, LayoutDashboard, LogOut, Newspaper, NotebookPen, Plus, ScanSearch, Settings, Trophy, User, Users } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth';
import { useBrand } from '../lib/brand';
import Avatar from './Avatar';
import Sessions from './Sessions';
import ThemeSwitch from './ThemeToggle';

type Item = { to: string; label: string; icon: typeof Plus; tone?: string };

// Later phases add their entries here once the pages work.
const workspace: Item[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, tone: 'bg-accent/15 text-accent' },
  { to: '/journal', label: 'Journal', icon: NotebookPen, tone: 'bg-info/15 text-info' },
  { to: '/backtest', label: 'Backtesting', icon: FlaskConical, tone: 'bg-warn/15 text-warn' },
];
const review: Item = { to: '/today', label: "Today's trade", icon: ScanSearch, tone: 'bg-success/15 text-success' };
const live: Item = { to: '/live', label: 'Live prop firm', icon: Trophy, tone: 'bg-warn/15 text-warn' };
const calculator: Item = { to: '/calculator', label: 'Calculator', icon: Calculator, tone: 'bg-accent/15 text-accent' };
const account: Item[] = [
  { to: '/profile', label: 'Profile', icon: User, tone: 'bg-info/15 text-info' },
  { to: '/settings', label: 'Settings', icon: Settings, tone: 'bg-accent/15 text-accent' },
];
// The menu is grouped by what the trader is doing.
const research: Item[] = [
  { to: '/news', label: 'News', icon: Newspaper, tone: 'bg-success/15 text-success' },
  { to: '/analysis', label: 'Analysis', icon: ChartCandlestick, tone: 'bg-info/15 text-info' },
  { to: '/library', label: 'Library', icon: BookOpen, tone: 'bg-warn/15 text-warn' },
];
const progress: Item[] = [
  { to: '/reports', label: 'Reports', icon: ChartColumn, tone: 'bg-accent/15 text-accent' },
  { to: '/goals', label: 'Goals', icon: Target, tone: 'bg-success/15 text-success' },
  { to: '/personal', label: 'Personal journal', icon: BookHeart, tone: 'bg-danger/15 text-danger' },
];
const admin: Item[] = [
  { to: '/admin/traders', label: 'Traders', icon: Users, tone: 'bg-info/15 text-info' },
  { to: '/admin/content', label: 'Content', icon: FolderCog, tone: 'bg-warn/15 text-warn' },
  { to: '/admin/activity', label: 'Activity', icon: Activity, tone: 'bg-danger/15 text-danger' },
  { to: '/admin/system', label: 'System', icon: SlidersHorizontal, tone: 'bg-accent/15 text-accent' },
];

function readCollapsed() {
  try { return localStorage.getItem('sidebar') === 'collapsed'; } catch { return false; }
}

/** `rail` hides labels: 'always' when collapsed, otherwise only below the lg breakpoint. */
type Rail = 'always' | 'tablet' | 'never';
const label: Record<Rail, string> = { always: 'sr-only', tablet: 'sr-only lg:not-sr-only', never: '' };
const centre: Record<Rail, string> = { always: 'justify-center', tablet: 'justify-center lg:justify-start', never: '' };
// Things that only fit when the menu shows its labels.
const full: Record<Rail, string> = { always: 'hidden', tablet: 'hidden lg:flex', never: 'flex' };

const row = 'relative flex h-10 w-full shrink-0 items-center gap-3 rounded-xl px-3 text-sm transition-colors';
const idle = 'text-text/80 hover:bg-bg hover:text-text';
const active = 'bg-line/70 font-medium text-text';
// The floating card shared by the sidebar and the phone menu.
const panel = 'relative flex h-full min-h-0 flex-col rounded-2xl border border-line bg-card shadow-xl';
// The round button that sits on the right edge of the card.
const edge = 'absolute top-5 -right-3.5 z-10 size-7 items-center justify-center rounded-full bg-accent-btn text-on-accent shadow-md';

type Tip = { text: string; top: number; left: number };

function Items({ items, rail, onNavigate, onTip }: { items: Item[]; rail: Rail; onNavigate?: () => void; onTip: (text: string, el?: HTMLElement) => void }) {
  return items.map(({ to, label: text, icon: Icon, tone }) => (
    <NavLink
      key={to} to={to} end={to === '/'} onClick={() => { onTip(''); onNavigate?.(); }}
      onMouseEnter={(e) => onTip(text, e.currentTarget)} onMouseLeave={() => onTip('')}
      onFocus={(e) => onTip(text, e.currentTarget)} onBlur={() => onTip('')}
      className={({ isActive }) => `${row} ${centre[rail]} ${isActive ? active : idle}`}
    >
      {({ isActive }) => (
        <>
          {isActive && <span aria-hidden className="absolute top-1/2 -left-3 h-7 w-1.5 -translate-y-1/2 rounded-r-full bg-danger" />}
          {tone
            ? <span aria-hidden className={`flex size-6 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="size-3.5" /></span>
            : <span aria-hidden className="flex size-6 shrink-0 items-center justify-center"><Icon className="size-4.5" /></span>}
          <span className={`min-w-0 flex-1 truncate ${label[rail]}`}>{text}</span>
          {tone && <ChevronRight className={`size-4 shrink-0 text-muted ${full[rail]}`} aria-hidden />}
        </>
      )}
    </NavLink>
  ));
}

function Section({ title, rail, children }: { title: string; rail: Rail; children: ReactNode }) {
  // The narrow menu has no room for the longer names, so a line separates its groups instead.
  return (
    <nav aria-label={title} className="grid shrink-0 gap-0.5 border-t border-line pt-3">
      <p aria-hidden className={`px-1 pb-1 text-xs font-semibold tracking-wider text-muted uppercase ${full[rail]}`}>{title}</p>
      {children}
    </nav>
  );
}

/** The menu itself: brand, search, pages, theme and the signed-in user. */
function SideMenu({ rail, onNavigate, onSearch }: { rail: Rail; onNavigate?: () => void; onSearch?: () => void }) {
  const { profile, signOut } = useAuth();
  const [query, setQuery] = useState('');
  const [tip, setTip] = useState<Tip>();
  const input = useRef<HTMLInputElement>(null);
  const wantsFocus = useRef(false);
  const name = profile?.full_name || profile?.email || '';
  const { name: appName, logo } = useBrand();

  useEffect(() => {
    if (wantsFocus.current && input.current?.offsetParent) input.current.focus();
    wantsFocus.current = false;
    // A hidden search box must not leave the menu filtered.
    if (!input.current?.offsetParent) setQuery('');
    setTip(undefined);
  }, [rail]);

  const { pathname } = useLocation();
  useEffect(() => { setQuery(''); setTip(undefined); }, [pathname]);

  // Tooltips are only useful while the label is hidden.
  function onTip(text: string, el?: HTMLElement) {
    const iconOnly = rail === 'always' || (rail === 'tablet' && !window.matchMedia('(min-width: 1024px)').matches);
    if (!el || !iconOnly) return setTip(undefined);
    const box = el.getBoundingClientRect();
    setTip({ text, top: box.top + box.height / 2, left: box.right + 16 });
  }

  const term = query.trim().toLowerCase();
  const match = (items: Item[]) => items.filter((i) => i.label.toLowerCase().includes(term));
  const groups = [
    { title: 'Trading', items: match([...workspace, review, live, calculator]) },
    { title: 'Research', items: match(research) },
    { title: 'Progress', items: match(progress) },
    { title: 'Admin', items: profile?.role === 'admin' ? match(admin) : [] },
    { title: 'Account', items: match(account) },
  ].filter((g) => g.items.length);

  return (
    <>
      <div className={`flex h-17 shrink-0 items-center gap-3 px-4 ${centre[rail]}`}>
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-btn text-on-accent">
          {logo ? <img src={logo} alt="" className="size-6 object-contain" /> : <ChartCandlestick className="size-5" />}
        </span>
        <span className={`min-w-0 truncate text-sm font-bold tracking-wide ${label[rail]}`}>{appName}</span>
      </div>

      <div className="shrink-0 px-3 pb-3">
        <label className={`relative block ${rail === 'never' ? '' : rail === 'always' ? 'hidden' : 'hidden lg:block'}`}>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input ref={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search menu..." aria-label="Search menu"
            className="h-10 w-full rounded-xl border border-transparent bg-bg pr-3 pl-9 text-base placeholder:text-muted md:text-sm" />
        </label>
        {rail !== 'never' && (
          <button type="button" aria-label="Search menu" onClick={() => { wantsFocus.current = true; onSearch?.(); }}
            className={`mx-auto size-11 items-center justify-center rounded-xl bg-bg text-muted hover:text-text ${rail === 'always' ? 'flex' : 'flex lg:hidden'}`}>
            <Search className="size-4.5" aria-hidden />
          </button>
        )}
      </div>

      <div onScroll={() => setTip(undefined)} className="flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-3">
        <Link to="/journal/new" onClick={onNavigate} aria-label="New trade"
          onMouseEnter={(e) => onTip('New trade', e.currentTarget)} onMouseLeave={() => onTip('')}
          className="flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent-btn text-sm font-medium text-on-accent hover:brightness-110">
          <Plus className="size-4.5" aria-hidden />
          <span className={label[rail]}>New trade</span>
        </Link>
        {groups.length === 0 && <p className="py-4 text-center text-sm text-muted">No pages found</p>}
        {groups.map((g) => (
          <Section key={g.title} title={g.title} rail={rail}>
            <Items items={g.items} rail={rail} onNavigate={onNavigate} onTip={onTip} />
          </Section>
        ))}
        {!term && rail !== 'always' && <div className={`mt-auto shrink-0 ${rail === 'tablet' ? 'hidden lg:block' : ''}`}><Sessions /></div>}
      </div>

      <div className="grid shrink-0 gap-3 border-t border-line p-3">
        {rail === 'tablet' ? (
          <>
            <ThemeSwitch compact className="flex lg:hidden" />
            <ThemeSwitch compact={false} className="hidden lg:grid" />
          </>
        ) : <ThemeSwitch compact={rail === 'always'} />}
        <div className={`flex items-center gap-2 ${rail === 'never' ? 'rounded-xl bg-bg p-2' : rail === 'always' ? 'flex-col' : 'flex-col lg:flex-row lg:rounded-xl lg:bg-bg lg:p-2'}`}>
          <Link to="/profile" onClick={onNavigate} aria-label="Your profile" className={`tap flex min-w-0 items-center gap-3 ${rail === 'never' ? 'flex-1' : rail === 'always' ? '' : 'lg:flex-1'}`}>
            <Avatar profile={profile} className="size-11 rounded-full ring-2 ring-accent/40" />
            <span className={`min-w-0 flex-1 ${label[rail]}`}>
              <span className="block truncate text-sm font-semibold">{name}</span>
              <span className="mt-0.5 inline-block rounded-full bg-accent/12 px-2 text-xs font-medium text-accent capitalize">{profile?.role}</span>
            </span>
          </Link>
          <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out" className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card hover:text-danger">
            <LogOut className="size-4.5" aria-hidden />
          </button>
        </div>
      </div>

      {tip && (
        <span role="tooltip" style={{ top: tip.top, left: tip.left }}
          className="pointer-events-none fixed z-40 -translate-y-1/2 rounded-lg bg-text px-3 py-1.5 text-xs font-medium whitespace-nowrap text-bg shadow-lg">
          {tip.text}
        </span>
      )}
    </>
  );
}

/** Phone menu on the left edge. A native dialog keeps focus inside and closes on Escape. */
function PhoneMenu({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog
      ref={ref} aria-label="Menu" onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="drawer m-0 h-dvh max-h-none w-[min(19rem,calc(100vw-2.5rem))] max-w-none overflow-visible bg-transparent py-3 pl-[max(0.75rem,env(safe-area-inset-left))] md:hidden"
    >
      <div className={panel}>
        <button type="button" onClick={onClose} aria-label="Close menu" className={`flex ${edge}`}>
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <SideMenu rail="never" onNavigate={onClose} />
      </div>
    </dialog>
  );
}

function Brand() {
  const { name, logo } = useBrand();
  const [first, ...rest] = name.split(' ');
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm font-bold tracking-wide">
      {logo ? <img src={logo} alt="" className="size-5 shrink-0 object-contain" /> : <ChartCandlestick className="size-5 shrink-0 text-accent" aria-hidden />}
      <span className="truncate">{first} <span className="text-accent">{rest.join(' ')}</span></span>
    </span>
  );
}

function TabBar({ more, onMore }: { more: boolean; onMore: () => void }) {
  const { pathname } = useLocation();
  const tab = 'flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem]';
  const inMore = [review, calculator, ...research, ...progress, ...account, ...admin].some((i) => pathname.startsWith(i.to));
  const link = ({ to, label: text, icon: Icon }: (typeof workspace)[number]) => (
    <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `${tab} ${isActive ? 'font-medium text-accent' : 'text-muted'}`}>
      <Icon className="size-5" aria-hidden />
      {text}
    </NavLink>
  );
  return (
    <nav aria-label="Main" className="print:hidden fixed inset-x-3 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-10 grid grid-cols-5 rounded-2xl border border-line bg-card shadow-xl md:hidden">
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
  // Tablets can open the full sidebar over the page.
  const [expanded, setExpanded] = useState(false);
  const { profile } = useAuth();
  const { pathname } = useLocation();
  // Tablets always get the compact rail.
  const compact = collapsed;
  // Dashboards and record lists use more of a very wide screen; forms stay narrow.
  const broad = ['/', '/journal', '/backtest', '/reports', '/admin/activity'].includes(pathname);
  const rail: Rail = expanded ? 'never' : compact ? 'always' : 'tablet';

  useEffect(() => { setExpanded(false); }, [pathname]);

  useEffect(() => {
    if (!expanded) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const close = () => setExpanded(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    desktop.addEventListener('change', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', close);
    };
  }, [expanded]);

  // The search icon in the narrow menu opens the full menu first.
  function openSearch() {
    if (window.matchMedia('(min-width: 1024px)').matches) {
      if (collapsed) toggle();
    } else setExpanded(true);
  }

  function toggle() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('sidebar', collapsed ? 'open' : 'collapsed'); } catch { /* preference only */ }
  }

  // The chart takes the whole screen; its own bar has the way back.
  if (pathname === '/chart') return <main><Outlet /></main>;

  return (
    <div className="flex min-h-dvh">
      {expanded && (
        <div aria-hidden onClick={() => setExpanded(false)} className="fixed inset-0 z-20 hidden bg-black/60 md:block lg:hidden" />
      )}
      {/* The menu is pinned to the window; this keeps its place beside the page. */}
      <div aria-hidden className={`print:hidden hidden shrink-0 md:block ${compact ? 'w-21' : 'w-21 lg:w-72'}`} />
      <aside className={`print:hidden fixed inset-y-0 left-[env(safe-area-inset-left)] hidden py-3 pl-3 md:block ${expanded ? 'z-30 w-72' : `z-10 ${compact ? 'w-21' : 'w-21 lg:w-72'}`}`}>
        <div className={panel}>
          <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
            aria-label={expanded ? 'Close sidebar' : 'Open sidebar'} className={`tap flex lg:hidden ${edge}`}>
            {expanded ? <ChevronLeft className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
          </button>
          <button type="button" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={`hidden lg:flex ${edge}`}>
            {collapsed ? <ChevronRight className="size-4" aria-hidden /> : <ChevronLeft className="size-4" aria-hidden />}
          </button>
          <SideMenu rail={rail} onSearch={openSearch} />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="print:hidden sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-line bg-bg-2 px-2 md:hidden">
          <button type="button" onClick={() => setMore(true)} aria-label="Open menu" aria-haspopup="dialog" className="flex size-11 shrink-0 items-center justify-center rounded-lg">
            <Menu className="size-5" aria-hidden />
          </button>
          <Brand />
          <Link to="/profile" aria-label="Your profile" className="tap ml-auto flex size-11 shrink-0 items-center justify-center">
            <Avatar profile={profile} className="size-10 rounded-full" />
          </Link>
        </header>
        <main key={pathname} className={`mx-auto p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] max-w-7xl md:p-6 ${broad ? 'min-[1920px]:max-w-[104rem]' : ''}`}><Outlet /></main>
      </div>

      <TabBar more={more} onMore={() => setMore(true)} />
      {more && <PhoneMenu onClose={() => setMore(false)} />}
    </div>
  );
}
