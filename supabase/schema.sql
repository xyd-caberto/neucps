-- NEUCPS CMS: run this file in Supabase SQL Editor.
-- First create/sign up the administrator in Supabase Authentication.
-- Then run the final INSERT below to grant that account admin access.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  category text not null check (category in ('news', 'announcement')),
  excerpt text not null default '',
  content text not null default '',
  cover_image text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists posts_public_feed_idx
  on public.posts (category, status, published_at desc);

create or replace function public.is_cps_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_cps_admin() from public;
grant execute on function public.is_cps_admin() to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.posts enable row level security;

revoke all on public.admin_users from anon, authenticated;
grant select on public.admin_users to authenticated;
drop policy if exists "Admins can view their own admin record" on public.admin_users;
create policy "Admins can view their own admin record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.posts to anon, authenticated;
grant insert, update, delete on public.posts to authenticated;

drop policy if exists "Public can read published posts" on public.posts;
create policy "Public can read published posts"
  on public.posts for select to anon, authenticated
  using (status = 'published');

drop policy if exists "Admins can read all posts" on public.posts;
create policy "Admins can read all posts"
  on public.posts for select to authenticated
  using (public.is_cps_admin());

drop policy if exists "Admins can create posts" on public.posts;
create policy "Admins can create posts"
  on public.posts for insert to authenticated
  with check (public.is_cps_admin() and author_id = (select auth.uid()));

drop policy if exists "Admins can update posts" on public.posts;
create policy "Admins can update posts"
  on public.posts for update to authenticated
  using (public.is_cps_admin())
  with check (public.is_cps_admin());

drop policy if exists "Admins can delete posts" on public.posts;
create policy "Admins can delete posts"
  on public.posts for delete to authenticated
  using (public.is_cps_admin());

-- Public image bucket. Upload/change/delete is admin-only.
insert into storage.buckets (id, name, public)
values ('cps-post-images', 'cps-post-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can view CPS post images" on storage.objects;
create policy "Public can view CPS post images"
  on storage.objects for select to public
  using (bucket_id = 'cps-post-images');

drop policy if exists "Admins can upload CPS post images" on storage.objects;
create policy "Admins can upload CPS post images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'cps-post-images' and public.is_cps_admin());

drop policy if exists "Admins can update CPS post images" on storage.objects;
create policy "Admins can update CPS post images"
  on storage.objects for update to authenticated
  using (bucket_id = 'cps-post-images' and public.is_cps_admin())
  with check (bucket_id = 'cps-post-images' and public.is_cps_admin());

drop policy if exists "Admins can delete CPS post images" on storage.objects;
create policy "Admins can delete CPS post images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'cps-post-images' and public.is_cps_admin());

-- Run this AFTER the email has registered in Authentication > Users.
insert into public.admin_users (user_id, email)
select id, email
from auth.users
where lower(email) = lower('roddneycaberto@gmail.com')
on conflict (user_id) do nothing;
