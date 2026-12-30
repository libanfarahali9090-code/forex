-- FOREX COMMAND: core schema
-- Educational / demo records only. No brokerage or payment data.

create type public.user_role as enum ('admin', 'trader');
create type public.account_status as enum ('pending', 'active', 'suspended');
create type public.trade_direction as enum ('buy', 'sell');
create type public.trade_result as enum ('win', 'loss', 'breakeven', 'open');
create type public.visibility as enum ('private', 'shared');

create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Users -----------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '' check (char_length(full_name) <= 120),
  role public.user_role not null default 'trader',
  status public.account_status not null default 'pending',
  phone text check (char_length(phone) <= 40),
  timezone text not null default 'UTC' check (char_length(timezone) <= 64),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  avatar_path text,
  can_share_analysis boolean not null default true,
  can_view_journals boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Trading journal -------------------------------------------------------------
create table public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.trades (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  account_id uuid,
  trade_date date not null,
  instrument text not null check (instrument in ('EURUSD', 'GBPUSD')),
  direction public.trade_direction not null,
  timeframe text not null,
  entry_price numeric(12, 5) not null check (entry_price > 0),
  stop_loss numeric(12, 5) check (stop_loss > 0),
  take_profit numeric(12, 5) check (take_profit > 0),
  exit_price numeric(12, 5) check (exit_price > 0),
  strategy text,
  setup text,
  result public.trade_result not null default 'open',
  r_multiple numeric(8, 2),
  notes text,
  rule_adherence boolean,
  mistake_categories text[] not null default '{}',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (account_id, owner_id) references public.trading_accounts (id, owner_id)
);
create index trades_owner_date on public.trades (owner_id, trade_date desc);

create table public.trade_attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trade_id uuid not null,
  kind text not null check (kind in ('before', 'after', 'other')),
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = owner_id::text),
  foreign key (trade_id, owner_id) references public.trades (id, owner_id) on delete cascade
);
create index trade_attachments_trade on public.trade_attachments (trade_id);

-- Backtesting (kept fully separate from the journal) --------------------------
create table public.backtest_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  year int not null check (year between 1970 and 2100),
  month int check (month between 1 and 12),
  instrument text not null check (instrument in ('EURUSD', 'GBPUSD')),
  strategy text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'completed', 'archived')),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (id, owner_id, instrument)
);
create index backtest_projects_owner on public.backtest_projects (owner_id, year, month);

create table public.backtest_trades (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  project_id uuid not null,
  instrument text not null,
  historical_date date not null,
  session text,
  timeframe text not null,
  direction public.trade_direction not null,
  setup text,
  entry_price numeric(12, 5) not null check (entry_price > 0),
  stop_loss numeric(12, 5) check (stop_loss > 0),
  take_profit numeric(12, 5) check (take_profit > 0),
  exit_price numeric(12, 5) check (exit_price > 0),
  result public.trade_result not null default 'open',
  r_multiple numeric(8, 2),
  before_path text check (split_part(before_path, '/', 1) = owner_id::text),
  after_path text check (split_part(after_path, '/', 1) = owner_id::text),
  comments text,
  rule_adherence boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, owner_id, instrument)
    references public.backtest_projects (id, owner_id, instrument) on delete cascade
);
create index backtest_trades_project on public.backtest_trades (project_id, historical_date);
create index backtest_trades_owner on public.backtest_trades (owner_id);

-- Research --------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('news', 'research', 'library')),
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, name)
);

create table public.market_analyses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  analysis_date date not null,
  period text not null default 'daily' check (period in ('daily', 'weekly')),
  instrument text not null check (instrument in ('EURUSD', 'GBPUSD', 'DXY')),
  daily_trend text,
  h4_structure text,
  h1_structure text,
  m15_momentum text,
  important_levels text,
  observations text,
  bullish_scenario text,
  bearish_scenario text,
  invalidation text,
  screenshot_path text check (split_part(screenshot_path, '/', 1) = owner_id::text),
  review_notes text,
  visibility public.visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index market_analyses_owner on public.market_analyses (owner_id, instrument, analysis_date desc);

create table public.news_events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  is_shared boolean not null default false,
  title text not null check (char_length(title) between 1 and 200),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  category_id uuid references public.categories (id) on delete set null,
  published_on date not null,
  importance text not null default 'medium' check (importance in ('low', 'medium', 'high')),
  previous text,
  forecast text,
  actual text,
  source text,
  source_url text check (source_url ~* '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index news_events_date on public.news_events (published_on desc);

create table public.news_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  news_event_id uuid not null references public.news_events (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index news_notes_owner on public.news_notes (owner_id, news_event_id);

-- Library ---------------------------------------------------------------------
create table public.books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  is_shared boolean not null default false,
  title text not null check (char_length(title) between 1 and 200),
  author text,
  category_id uuid references public.categories (id) on delete set null,
  description text,
  file_path text,
  cover_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reading_progress (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  status text not null default 'to_read' check (status in ('to_read', 'reading', 'finished')),
  progress int not null default 0 check (progress between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, book_id)
);

create table public.book_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  book_id uuid not null references public.books (id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'highlight', 'summary', 'bookmark')),
  chapter text,
  page int check (page > 0),
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index book_notes_owner on public.book_notes (owner_id, book_id);

-- Personal --------------------------------------------------------------------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  entry_date date not null,
  kind text not null default 'daily' check (kind in ('daily', 'weekly', 'monthly')),
  title text not null check (char_length(title) between 1 and 200),
  reflection text,
  lessons text,
  mistakes text,
  improvements text,
  study_progress text,
  observations text,
  attachment_paths text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journal_entries_owner on public.journal_entries (owner_id, entry_date desc);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('study', 'reading', 'backtesting', 'research', 'checklist', 'weekly_review')),
  title text not null check (char_length(title) between 1 and 200),
  target int check (target > 0),
  progress int not null default 0 check (progress >= 0),
  due_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index goals_owner on public.goals (owner_id, due_date);

-- Platform --------------------------------------------------------------------
create table public.activity_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index activity_logs_created on public.activity_logs (created_at desc);
create index activity_logs_actor on public.activity_logs (actor_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  body text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

create table public.shared_resources (
  id uuid primary key default gen_random_uuid(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  kind text not null default 'resource' check (kind in ('resource', 'announcement')),
  title text not null check (char_length(title) between 1 and 200),
  body text,
  url text check (url ~* '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.platform_settings (
  id boolean primary key default true check (id),
  app_name text not null default 'FOREX COMMAND',
  logo_path text,
  default_theme text not null default 'dark' check (default_theme in ('dark', 'light')),
  notifications_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.platform_settings default values;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','trading_accounts','trades','trade_attachments','backtest_projects','backtest_trades',
    'categories','market_analyses','news_events','news_notes','books','reading_progress','book_notes',
    'journal_entries','goals','notifications','shared_resources','platform_settings']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;
