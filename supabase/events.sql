-- NEUCPS event calendar. Run once in Supabase SQL Editor.
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date not null,
  start_time time,
  end_time time,
  location text not null default '',
  description text not null default '',
  cover_image text,
  status text not null default 'draft' check (status in ('draft','published','cancelled')),
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists events_public_calendar_idx on public.events (status,event_date,start_time);
alter table public.events enable row level security;
grant select on public.events to anon, authenticated;
grant insert,update,delete on public.events to authenticated;
drop policy if exists "Public can read published future events" on public.events;
create policy "Public can read published future events" on public.events
 for select to anon,authenticated using (status='published');
drop policy if exists "Admins can read all events" on public.events;
create policy "Admins can read all events" on public.events
 for select to authenticated using (public.is_cps_admin());
drop policy if exists "Admins can create events" on public.events;
create policy "Admins can create events" on public.events
 for insert to authenticated with check (public.is_cps_admin() and author_id=(select auth.uid()));
drop policy if exists "Admins can update events" on public.events;
create policy "Admins can update events" on public.events
 for update to authenticated using (public.is_cps_admin()) with check (public.is_cps_admin());
drop policy if exists "Admins can delete events" on public.events;
create policy "Admins can delete events" on public.events
 for delete to authenticated using (public.is_cps_admin());
