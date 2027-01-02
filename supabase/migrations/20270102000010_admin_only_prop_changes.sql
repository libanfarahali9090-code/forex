-- Only an administrator may change or delete prop firm rules and live accounts.
-- A trader can still add them and read their own. Safe to run more than once.

do $$
declare t text;
begin
  foreach t in array array['prop_firms','trading_accounts'] loop
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('drop policy if exists owner_read on public.%I', t);
    execute format('drop policy if exists owner_add on public.%I', t);
    execute format('drop policy if exists admin_write on public.%I', t);
    execute format('create policy owner_read on public.%I for select to authenticated
      using (owner_id = (select auth.uid()) and (select public.is_active()))', t);
    execute format('create policy owner_add on public.%I for insert to authenticated
      with check (owner_id = (select auth.uid()) and (select public.is_active()))', t);
    execute format('create policy admin_write on public.%I for all to authenticated
      using ((select public.is_admin())) with check ((select public.is_admin()))', t);
  end loop;
end $$;
