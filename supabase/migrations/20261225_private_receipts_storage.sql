-- SkiPark Pro: Privat lagringsbøtte og eierbegrenset RLS for kvitteringer
-- Kjør denne migrasjonen manuelt i Supabase SQL Editor eller via Supabase CLI.
-- VIKTIG: Bøtten er privat (public = false). Tilgang gis kun via kortvarige signerte URL-er.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ski-receipts',
  'ski-receipts',
  false,
  8388608, -- 8 MB
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Rydd opp eldre policynavn hvis migrasjonen kjøres på nytt
drop policy if exists "ski_receipts_owner_select" on storage.objects;
drop policy if exists "ski_receipts_owner_insert" on storage.objects;
drop policy if exists "ski_receipts_owner_update" on storage.objects;
drop policy if exists "ski_receipts_owner_delete" on storage.objects;

-- Sti-format: <auth.uid()>/<ski_id>/<uuid>.<ext>
-- Kun innlogget eier kan lese egne kvitteringer
create policy "ski_receipts_owner_select"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'ski-receipts'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Kun innlogget eier kan laste opp til egen mappe
create policy "ski_receipts_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'ski-receipts'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Kun innlogget eier kan oppdatere egne kvitteringer
create policy "ski_receipts_owner_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'ski-receipts'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'ski-receipts'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Kun innlogget eier kan slette egne kvitteringer
create policy "ski_receipts_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'ski-receipts'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );
