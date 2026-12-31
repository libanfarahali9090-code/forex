-- System settings: logo storage and the default theme for new accounts. Safe to run more than once.

-- The logo appears in the navigation, so this bucket is public. Only administrators can change it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists branding_admin on storage.objects;
create policy branding_admin on storage.objects for all to authenticated
  using (bucket_id = 'branding' and (select public.is_admin()))
  with check (bucket_id = 'branding' and (select public.is_admin()));

create or replace function public.apply_default_theme() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.theme := coalesce((select default_theme from public.platform_settings), new.theme);
  return new;
end $$;
revoke all on function public.apply_default_theme() from public, anon, authenticated;

drop trigger if exists apply_default_theme on public.profiles;
create trigger apply_default_theme before insert on public.profiles
  for each row execute function public.apply_default_theme();
