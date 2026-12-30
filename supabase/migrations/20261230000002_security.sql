-- Roles, row level security, audit trail.

-- Helpers. SECURITY DEFINER so policies on profiles do not recurse.
create function public.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active')
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role = 'admin')
$$;

create function public.can_view_journals() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active' and role = 'admin' and can_view_journals)
$$;

-- Every new auth user starts as a PENDING trader with no data access.
-- Role and status never come from user-supplied metadata.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.handle_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
create trigger on_auth_user_email after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function public.handle_email_change();

-- Admin changes to traders go through this function only.
create function public.admin_update_trader(
  target uuid,
  new_full_name text,
  new_status public.account_status,
  new_can_share boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare before_row public.profiles;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into before_row from public.profiles where id = target for update;
  if not found or before_row.role <> 'trader' then
    raise exception 'Trader not found' using errcode = 'P0002';
  end if;
  update public.profiles
     set full_name = new_full_name, status = new_status, can_share_analysis = new_can_share
   where id = target;
  insert into public.activity_logs (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'admin_update', 'profiles', target, jsonb_build_object(
    'before', jsonb_build_object('full_name', before_row.full_name, 'status', before_row.status, 'can_share_analysis', before_row.can_share_analysis),
    'after', jsonb_build_object('full_name', new_full_name, 'status', new_status, 'can_share_analysis', new_can_share)));
end $$;

-- Bootstrap: run from the Supabase SQL editor only (not callable through the API).
create function public.promote_to_admin(user_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  update public.profiles set role = 'admin', status = 'active'
   where lower(email) = lower(user_email) returning id into target;
  if target is null then
    raise exception 'No user with email %', user_email;
  end if;
  insert into public.activity_logs (action, entity, entity_id) values ('promote_admin', 'profiles', target);
end $$;

-- Audit trail: records who did what, never the record contents.
create function public.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare row_id uuid;
begin
  row_id := case when tg_op = 'DELETE' then old.id else new.id end;
  insert into public.activity_logs (actor_id, action, entity, entity_id)
  values ((select id from public.profiles where id = auth.uid()), lower(tg_op), tg_table_name, row_id);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['trades','backtest_projects','backtest_trades','market_analyses','news_events',
                           'books','journal_entries','goals','shared_resources','categories']
  loop
    execute format('create trigger log_activity after insert or update or delete on public.%I for each row execute function public.log_activity()', t);
  end loop;
end $$;

-- Privileges: start from nothing, grant only what the app needs. ---------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant execute on function public.is_active(), public.is_admin(), public.can_view_journals(),
  public.admin_update_trader(uuid, text, public.account_status, boolean) to authenticated;

grant select on public.profiles to authenticated;
-- role, status, email and permission columns are deliberately NOT updatable.
grant update (full_name, phone, timezone, theme, avatar_path) on public.profiles to authenticated;

grant select, insert, update, delete on
  public.trading_accounts, public.trades, public.trade_attachments, public.backtest_projects,
  public.backtest_trades, public.categories, public.market_analyses, public.news_events,
  public.news_notes, public.books, public.reading_progress, public.book_notes,
  public.journal_entries, public.goals, public.shared_resources to authenticated;
grant select on public.activity_logs, public.notifications, public.platform_settings to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant update (app_name, logo_path, default_theme, notifications_enabled) on public.platform_settings to authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Profiles
create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select public.is_active()))
  with check (id = (select auth.uid()));

-- Strictly private: owner only, not even administrators.
do $$
declare t text;
begin
  foreach t in array array['news_notes','reading_progress','book_notes'] loop
    execute format('create policy owner_all on public.%I for all to authenticated
      using (owner_id = (select auth.uid()) and (select public.is_active()))
      with check (owner_id = (select auth.uid()) and (select public.is_active()))', t);
  end loop;
end $$;

-- Owner manages; administrators may read for review.
do $$
declare t text;
begin
  foreach t in array array['trading_accounts','trades','trade_attachments','backtest_projects','backtest_trades','goals'] loop
    execute format('create policy owner_all on public.%I for all to authenticated
      using (owner_id = (select auth.uid()) and (select public.is_active()))
      with check (owner_id = (select auth.uid()) and (select public.is_active()))', t);
    execute format('create policy admin_read on public.%I for select to authenticated
      using ((select public.is_admin()))', t);
  end loop;
end $$;

-- Personal journal: owner, plus administrators explicitly authorised.
create policy owner_all on public.journal_entries for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_active()))
  with check (owner_id = (select auth.uid()) and (select public.is_active()));
create policy authorised_admin_read on public.journal_entries for select to authenticated
  using ((select public.can_view_journals()));

-- Market analysis: private by default; shared ones are readable by active users.
create policy read_analysis on public.market_analyses for select to authenticated
  using ((select public.is_active()) and (owner_id = (select auth.uid()) or visibility = 'shared'));
create policy insert_analysis on public.market_analyses for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_active()) and (visibility = 'private'
    or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.can_share_analysis)));
create policy update_analysis on public.market_analyses for update to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_active()))
  with check (owner_id = (select auth.uid()) and (visibility = 'private'
    or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.can_share_analysis)));
create policy delete_analysis on public.market_analyses for delete to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_active()));

-- News and books: own items, plus items published by an administrator.
do $$
declare t text;
begin
  foreach t in array array['news_events','books'] loop
    execute format('create policy read_rows on public.%I for select to authenticated
      using ((select public.is_active()) and (owner_id = (select auth.uid()) or is_shared))', t);
    execute format('create policy insert_rows on public.%I for insert to authenticated
      with check (owner_id = (select auth.uid()) and (select public.is_active())
        and (not is_shared or (select public.is_admin())))', t);
    execute format('create policy update_rows on public.%I for update to authenticated
      using ((select public.is_active()) and (owner_id = (select auth.uid()) or (is_shared and (select public.is_admin()))))
      with check ((owner_id = (select auth.uid()) and not is_shared) or (select public.is_admin()))', t);
    execute format('create policy delete_rows on public.%I for delete to authenticated
      using ((select public.is_active()) and (owner_id = (select auth.uid()) or (is_shared and (select public.is_admin()))))', t);
  end loop;
end $$;

-- Notes and progress may only point at items the user can see.
create policy visible_parent on public.news_notes as restrictive for insert to authenticated
  with check (exists (select 1 from public.news_events e where e.id = news_event_id));
create policy visible_parent_update on public.news_notes as restrictive for update to authenticated
  using (true) with check (exists (select 1 from public.news_events e where e.id = news_event_id));
do $$
declare t text;
begin
  foreach t in array array['reading_progress','book_notes'] loop
    execute format('create policy visible_parent on public.%I as restrictive for insert to authenticated
      with check (exists (select 1 from public.books b where b.id = book_id))', t);
    execute format('create policy visible_parent_update on public.%I as restrictive for update to authenticated
      using (true) with check (exists (select 1 from public.books b where b.id = book_id))', t);
  end loop;
end $$;

-- Admin-managed shared content.
do $$
declare t text;
begin
  foreach t in array array['categories','shared_resources'] loop
    execute format('create policy read_rows on public.%I for select to authenticated using ((select public.is_active()))', t);
    execute format('create policy admin_write on public.%I for all to authenticated
      using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;

create policy read_settings on public.platform_settings for select to authenticated using ((select public.is_active()));
create policy admin_settings on public.platform_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

create policy admin_read_logs on public.activity_logs for select to authenticated using ((select public.is_admin()));

create policy own_notifications on public.notifications for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_active()))
  with check (user_id = (select auth.uid()));

insert into public.categories (kind, name)
select 'news', unnest(array['Central banks','Interest rates','Inflation','Employment','GDP','Economic growth','Major financial developments'])
union all
select 'library', unnest(array['Forex fundamentals','Technical analysis','Price action','Market structure','Risk management','Psychology','Backtesting','Economic research']);
