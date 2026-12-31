-- Prop firm rule sets for testing backtests. Simulation only. Safe to run more than once.

create table if not exists public.prop_firms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  account_size numeric(12, 2) not null check (account_size > 0),
  risk_pct numeric(5, 2) not null check (risk_pct > 0 and risk_pct <= 100),
  targets numeric[] not null default '{}' check (cardinality(targets) <= 4 and 0 < all (targets)),
  daily_loss_pct numeric(5, 2) check (daily_loss_pct > 0 and daily_loss_pct <= 100),
  max_loss_pct numeric(5, 2) not null check (max_loss_pct > 0 and max_loss_pct <= 100),
  drawdown text not null default 'static' check (drawdown in ('static', 'day', 'trade')),
  locks_at_start boolean not null default false,
  min_days int not null default 0 check (min_days between 0 and 365),
  min_day_profit_pct numeric(5, 2) not null default 0 check (min_day_profit_pct >= 0),
  max_days int check (max_days > 0),
  consistency_pct numeric(5, 2) check (consistency_pct > 0 and consistency_pct <= 100),
  max_trades_per_day int check (max_trades_per_day > 0),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

drop trigger if exists set_updated_at on public.prop_firms;
create trigger set_updated_at before update on public.prop_firms
  for each row execute function public.set_updated_at();
drop trigger if exists log_activity on public.prop_firms;
create trigger log_activity after insert or update or delete on public.prop_firms
  for each row execute function public.log_activity();

revoke all on public.prop_firms from anon, authenticated;
grant select, insert, update, delete on public.prop_firms to authenticated;
grant all on public.prop_firms to service_role;
alter table public.prop_firms enable row level security;
drop policy if exists owner_all on public.prop_firms;
create policy owner_all on public.prop_firms for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_active()))
  with check (owner_id = (select auth.uid()) and (select public.is_active()));

-- A project can be tested against one of its owner's rule sets.
alter table public.backtest_projects add column if not exists prop_firm_id uuid;
alter table public.backtest_projects drop constraint if exists backtest_projects_prop_firm;
alter table public.backtest_projects add constraint backtest_projects_prop_firm
  foreign key (prop_firm_id, owner_id) references public.prop_firms (id, owner_id) on delete set null (prop_firm_id);
