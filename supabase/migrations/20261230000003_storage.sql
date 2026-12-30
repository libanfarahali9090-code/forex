-- Private storage buckets. Object paths always start with the owner's user id:
--   <user-id>/<file>        (library also has shared/<file>, admin-managed)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('screenshots', 'screenshots', false, 5242880, array['image/png','image/jpeg','image/webp']),
  ('journal', 'journal', false, 10485760, array['image/png','image/jpeg','image/webp','application/pdf']),
  ('library', 'library', false, 52428800, array['application/pdf','image/png','image/jpeg','image/webp']);

create policy owner_files on storage.objects for all to authenticated
  using (bucket_id in ('screenshots','journal','library')
    and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_active()))
  with check (bucket_id in ('screenshots','journal','library')
    and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_active()));

create policy admin_review_screenshots on storage.objects for select to authenticated
  using (bucket_id = 'screenshots' and (select public.is_admin()));

create policy authorised_admin_journal_files on storage.objects for select to authenticated
  using (bucket_id = 'journal' and (select public.can_view_journals()));

create policy shared_library_read on storage.objects for select to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = 'shared' and (select public.is_active()));

create policy shared_library_admin on storage.objects for all to authenticated
  using (bucket_id = 'library' and (storage.foldername(name))[1] = 'shared' and (select public.is_admin()))
  with check (bucket_id = 'library' and (storage.foldername(name))[1] = 'shared' and (select public.is_admin()));
