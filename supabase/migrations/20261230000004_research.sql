-- Phase 4: editable analysis templates, and access needed for shared analyses.

create table public.analysis_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  period text not null default 'daily' check (period in ('daily', 'weekly')),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object' and pg_column_size(content) < 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index analysis_templates_owner on public.analysis_templates (owner_id, name);
create trigger set_updated_at before update on public.analysis_templates
  for each row execute function public.set_updated_at();

revoke all on public.analysis_templates from anon, authenticated;
grant select, insert, update, delete on public.analysis_templates to authenticated;
grant all on public.analysis_templates to service_role;
alter table public.analysis_templates enable row level security;
create policy owner_all on public.analysis_templates for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_active()))
  with check (owner_id = (select auth.uid()) and (select public.is_active()));

-- A screenshot attached to a SHARED analysis is readable by active users.
create policy shared_analysis_screenshots on storage.objects for select to authenticated
  using (bucket_id = 'screenshots' and (select public.is_active()) and exists (
    select 1 from public.market_analyses a where a.screenshot_path = name and a.visibility = 'shared'));

-- Names (only) of people who have shared an analysis. Profiles stay private otherwise.
create function public.shared_authors() returns table (id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name from public.profiles p
  where public.is_active()
    and exists (select 1 from public.market_analyses a where a.owner_id = p.id and a.visibility = 'shared')
$$;
revoke all on function public.shared_authors() from public, anon;
grant execute on function public.shared_authors() to authenticated;
