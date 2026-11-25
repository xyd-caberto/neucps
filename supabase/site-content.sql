-- Run once in Supabase SQL Editor to enable CMS editing for the public site sections.
create table if not exists public.site_content (
  content_key text primary key,
  content jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
grant select on public.site_content to anon, authenticated;
grant insert, update, delete on public.site_content to authenticated;
drop policy if exists "Public can read website content" on public.site_content;
create policy "Public can read website content" on public.site_content
  for select to anon, authenticated using (true);
drop policy if exists "Admins can manage website content" on public.site_content;
create policy "Admins can manage website content" on public.site_content
  for all to authenticated using (public.is_cps_admin())
  with check (public.is_cps_admin());
