-- Lets an administrator read traders' prop firm rule sets, so reports can judge their challenges.
-- Read only. Safe to run more than once.

drop policy if exists admin_read on public.prop_firms;
create policy admin_read on public.prop_firms for select to authenticated
  using ((select public.is_admin()));
