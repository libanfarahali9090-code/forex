-- Phase 4: editable analysis templates, and access needed for shared analyses.
-- Safe to run more than once.

-- Stop with a clear message if this database does not have the base setup.
do $$
begin
  if to_regclass('public.profiles') is null or to_regclass('public.market_analyses') is null
     or to_regprocedure('public.is_active()') is null then
    raise exception 'The base FOREX COMMAND setup is missing here. Check that this is the right Supabase project, then run migrations 1 to 3 first.';
  end if;
end $$;

-- Normally created by migration 1. Defined here too in case it is absent.
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Restore the "last updated" trigger on any table that has lost it.
do $$
declare t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    where c.table_schema = 'public' and c.column_name = 'updated_at'
      and not exists (select 1 from pg_trigger g where g.tgname = 'set_updated_at'
        and g.tgrelid = format('public.%I', c.table_name)::regclass)
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

create table if not exists public.analysis_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  period text not null default 'daily' check (period in ('daily', 'weekly')),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists analysis_templates_owner on public.analysis_templates (owner_id, name);
drop trigger if exists set_updated_at on public.analysis_templates;
create trigger set_updated_at before update on public.analysis_templates
  for each row execute function public.set_updated_at();

revoke all on public.analysis_templates from anon, authenticated;
grant select, insert, update, delete on public.analysis_templates to authenticated;
grant all on public.analysis_templates to service_role;
alter table public.analysis_templates enable row level security;
drop policy if exists owner_all on public.analysis_templates;
create policy owner_all on public.analysis_templates for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_active()))
  with check (owner_id = (select auth.uid()) and (select public.is_active()));

-- A screenshot attached to a SHARED analysis is readable by active users.
drop policy if exists shared_analysis_screenshots on storage.objects;
create policy shared_analysis_screenshots on storage.objects for select to authenticated
  using (bucket_id = 'screenshots' and (select public.is_active()) and exists (
    select 1 from public.market_analyses a where a.screenshot_path = name and a.visibility = 'shared'));

-- Names (only) of people who have shared an analysis. Profiles stay private otherwise.
create or replace function public.shared_authors() returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name from public.profiles p
  where public.is_active()
    and exists (select 1 from public.market_analyses a where a.owner_id = p.id and a.visibility = 'shared')
$$;
revoke all on function public.shared_authors() from public, anon;
grant execute on function public.shared_authors() to authenticated;
