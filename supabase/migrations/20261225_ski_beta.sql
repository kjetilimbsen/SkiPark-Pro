-- Additiv SQL-migrasjon for SkiPark Pro Beta:
-- 1) Privat Storage-bøtte for skibilder (maks 5 MB, eier-RLS)
-- 2) Privat Storage-bøtte for tilbakemeldings-skjermbilder (kun innlogget opplasting, eier-mappe)
-- 3) Tabell public.beta_feedback med kun INSERT-tilgang for klienter (ingen lesing/redigering/sletting),
--    streng input-validering, honeypot og enkel innebygd spam-begrensning.
--
-- Ingen service key, ingen eksterne avhengigheter, ingen destruktive endringer.
-- Kjør denne filen manuelt i Supabase SQL Editor når du er klar.

-- =====================================================================
-- 1. PRIVAT STORAGE: ski-photos
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ski-photos',
  'ski-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "ski_photos_select_own" on storage.objects;
create policy "ski_photos_select_own"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'ski-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "ski_photos_insert_own" on storage.objects;
create policy "ski_photos_insert_own"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'ski-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and coalesce((storage.foldername(name))[2], '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and name not like '%..%'
  and name not like '%\%'
);

drop policy if exists "ski_photos_update_own" on storage.objects;
create policy "ski_photos_update_own"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'ski-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'ski-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and name not like '%..%'
  and name not like '%\%'
);

drop policy if exists "ski_photos_delete_own" on storage.objects;
create policy "ski_photos_delete_own"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'ski-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- =====================================================================
-- 2. PRIVAT STORAGE: feedback-screenshots (kun innloggede kan laste opp)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'feedback-screenshots',
  'feedback-screenshots',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "feedback_screenshots_insert_auth" on storage.objects;
create policy "feedback_screenshots_insert_auth"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'feedback-screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
  and name not like '%..%'
  and name not like '%\%'
);

-- Merk: Ingen SELECT/UPDATE/DELETE-policy for klienter på feedback-screenshots.
-- Kun prosjekteier via Supabase Dashboard kan se innsendte skjermbilder.

-- =====================================================================
-- 3. TABELL: public.beta_feedback (RLS: KUN INSERT)
-- =====================================================================
create table if not exists public.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid(),
  category text not null,
  description text not null,
  email text,
  screenshot_path text,
  page_path text not null,
  app_version text not null,
  client_timestamp timestamptz,
  client_hash text,
  honeypot text default '',
  created_at timestamptz not null default now(),
  constraint beta_feedback_category_chk check (
    category in ('feil', 'forbedring', 'manglende_funksjon', 'ros', 'annet')
  ),
  constraint beta_feedback_description_chk check (
    char_length(trim(description)) between 10 and 2000
  ),
  constraint beta_feedback_email_chk check (
    email is null or (
      char_length(email) <= 254
      and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    )
  ),
  constraint beta_feedback_screenshot_chk check (
    screenshot_path is null or (
      char_length(screenshot_path) <= 220
      and screenshot_path not like '%..%'
      and screenshot_path not like '%\%'
      and screenshot_path ~* '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
    )
  ),
  constraint beta_feedback_page_path_chk check (
    char_length(page_path) between 1 and 200
    and page_path like '/%'
    and page_path not like '%?%'
    and page_path not like '%#%'
  ),
  constraint beta_feedback_version_chk check (
    char_length(trim(app_version)) between 1 and 40
  ),
  constraint beta_feedback_client_hash_chk check (
    client_hash is null or char_length(client_hash) <= 80
  ),
  constraint beta_feedback_honeypot_chk check (
    coalesce(honeypot, '') = ''
  )
);

create index if not exists idx_beta_feedback_created_at
  on public.beta_feedback (created_at desc);

create index if not exists idx_beta_feedback_user_created
  on public.beta_feedback (user_id, created_at desc)
  where user_id is not null;

create index if not exists idx_beta_feedback_client_created
  on public.beta_feedback (client_hash, created_at desc)
  where client_hash is not null;

alter table public.beta_feedback enable row level security;

-- Nullstill rettigheter og gi KUN INSERT til klientroller (ingen lesing/oppdatering/sletting)
revoke all on table public.beta_feedback from anon, authenticated;
grant insert on table public.beta_feedback to anon, authenticated;

drop policy if exists "beta_feedback_insert_anon" on public.beta_feedback;
create policy "beta_feedback_insert_anon"
on public.beta_feedback
for insert
to anon
with check (
  user_id is null
  and screenshot_path is null
  and coalesce(honeypot, '') = ''
);

drop policy if exists "beta_feedback_insert_auth" on public.beta_feedback;
create policy "beta_feedback_insert_auth"
on public.beta_feedback
for insert
to authenticated
with check (
  (user_id is null or user_id = auth.uid())
  and (
    screenshot_path is null
    or screenshot_path like auth.uid()::text || '/%'
  )
  and coalesce(honeypot, '') = ''
);

-- Spam-begrensning og tvunget server-tidspunkt uten eksterne avhengigheter
create or replace function public.enforce_beta_feedback_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  recent_user_count integer := 0;
  recent_client_count integer := 0;
  recent_anon_global_count integer := 0;
begin
  if coalesce(new.honeypot, '') <> '' then
    raise exception 'Avvist som automatisk innsending.' using errcode = '22023';
  end if;

  -- Alltid serverstyrt tidspunkt
  new.created_at := now();
  new.description := trim(new.description);
  if new.email is not null then
    new.email := nullif(trim(new.email), '');
  end if;

  if new.user_id is not null then
    select count(*) into recent_user_count
    from public.beta_feedback
    where user_id = new.user_id
      and created_at >= now() - interval '10 minutes';

    if recent_user_count >= 5 then
      raise exception 'For mange tilbakemeldinger på kort tid. Prøv igjen om noen minutter.'
        using errcode = 'P0001';
    end if;
  else
    if new.client_hash is not null and new.client_hash <> '' then
      select count(*) into recent_client_count
      from public.beta_feedback
      where client_hash = new.client_hash
        and created_at >= now() - interval '10 minutes';

      if recent_client_count >= 3 then
        raise exception 'For mange tilbakemeldinger på kort tid. Prøv igjen om noen minutter.'
          using errcode = 'P0001';
      end if;
    end if;

    -- Grov beskyttelse mot anonym masse-spam uten client_hash
    select count(*) into recent_anon_global_count
    from public.beta_feedback
    where user_id is null
      and created_at >= now() - interval '10 minutes';

    if recent_anon_global_count >= 30 then
      raise exception 'Tilbakemeldingsskjemaet er midlertidig travlt. Prøv igjen litt senere.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_beta_feedback_rate_limit on public.beta_feedback;
create trigger trg_beta_feedback_rate_limit
before insert on public.beta_feedback
for each row
execute function public.enforce_beta_feedback_rate_limit();
