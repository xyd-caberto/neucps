-- NEUCPS CMS upgrade (phases 1-3). Run once in the Supabase SQL Editor,
-- after schema.sql, events.sql and site-content.sql. Safe to run again.
-- Additive only: no existing table, column, row or policy is removed.
begin;

-- Unpublished working copies. Kept apart from site_content because that table
-- is publicly readable.
create table if not exists public.content_drafts (
  content_key text primary key,
  content jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.content_drafts enable row level security;
revoke all on public.content_drafts from anon, authenticated;
grant select, insert, update, delete on public.content_drafts to authenticated;
drop policy if exists "Admins can manage content drafts" on public.content_drafts;
create policy "Admins can manage content drafts" on public.content_drafts
  for all to authenticated using (public.is_cps_admin()) with check (public.is_cps_admin());

-- Media library index for files in the existing cps-post-images bucket.
create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,
  url text not null,
  name text not null,
  mime_type text not null default '',
  size_bytes bigint not null default 0,
  width integer,
  height integer,
  folder text not null default 'general',
  alt text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.media_assets enable row level security;
revoke all on public.media_assets from anon, authenticated;
grant select, insert, update, delete on public.media_assets to authenticated;
drop policy if exists "Admins can manage media assets" on public.media_assets;
create policy "Admins can manage media assets" on public.media_assets
  for all to authenticated using (public.is_cps_admin()) with check (public.is_cps_admin());

-- Per-image display settings (alt text, fit, focal point, ratio, mobile image).
alter table public.posts  add column if not exists cover_settings jsonb not null default '{}'::jsonb;
alter table public.events add column if not exists cover_settings jsonb not null default '{}'::jsonb;

commit;
notify pgrst, 'reload schema';
