-- NEUCPS CMS phases 5-6: bulletin options, scheduling, expiry and revision history.
-- Run once in the WEBSITE project's SQL Editor, after cms-blocks.sql. Safe to run again.
-- Adds columns and one table, widens the allowed statuses, and replaces the two
-- "public can read" rules on posts and events. No content is changed or removed.
do $$
begin
  if to_regclass('public.admin_users') is null or to_regclass('public.posts') is null
     or to_regclass('public.events') is null or to_regclass('public.site_content') is null then
    raise exception 'Wrong database, or earlier setup is missing: run schema.sql, events.sql, site-content.sql and cms-upgrade.sql in the website project first.';
  end if;
end $$;

begin;

alter table public.posts
  add column if not exists pinned boolean not null default false,
  add column if not exists featured boolean not null default false,
  add column if not exists show_on_home boolean not null default true,
  add column if not exists publish_at timestamptz,
  add column if not exists expires_at timestamptz;
alter table public.events
  add column if not exists show_on_home boolean not null default true,
  add column if not exists publish_at timestamptz,
  add column if not exists expires_at timestamptz;

alter table public.posts drop constraint if exists posts_status_check;
alter table public.posts add constraint posts_status_check
  check (status in ('draft','in_review','scheduled','published','archived'));
alter table public.events drop constraint if exists events_status_check;
alter table public.events add constraint events_status_check
  check (status in ('draft','in_review','scheduled','published','archived','cancelled'));
alter table public.posts drop constraint if exists posts_schedule_check;
alter table public.posts add constraint posts_schedule_check check (status <> 'scheduled' or publish_at is not null);
alter table public.events drop constraint if exists events_schedule_check;
alter table public.events add constraint events_schedule_check check (status <> 'scheduled' or publish_at is not null);

-- Visibility is decided at read time, so no scheduled server job is needed.
drop policy if exists "Public can read published posts" on public.posts;
create policy "Public can read published posts" on public.posts for select to anon, authenticated
  using ((status = 'published' or (status = 'scheduled' and publish_at <= now()))
         and (expires_at is null or expires_at > now()));
drop policy if exists "Public can read published future events" on public.events;
create policy "Public can read published future events" on public.events for select to anon, authenticated
  using ((status = 'published' or (status = 'scheduled' and publish_at <= now()))
         and (expires_at is null or expires_at > now()));

create table if not exists public.content_revisions (
  id bigint generated always as identity primary key,
  source text not null,
  record_key text not null,
  data jsonb not null,
  created_by uuid,
  created_email text,
  created_at timestamptz not null default now()
);
create index if not exists content_revisions_lookup_idx on public.content_revisions (source, record_key, id desc);
alter table public.content_revisions enable row level security;
-- Read-only for admins. Only the trigger below can write history.
revoke all on public.content_revisions from anon, authenticated;
grant select on public.content_revisions to authenticated;
drop policy if exists "Admins can read revisions" on public.content_revisions;
create policy "Admins can read revisions" on public.content_revisions
  for select to authenticated using (public.is_cps_admin());

create or replace function public.cps_record_revision()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  snapshot jsonb := to_jsonb(new);
  item_key text := case when tg_table_name = 'site_content' then to_jsonb(new)->>'content_key' else to_jsonb(new)->>'id' end;
  actor uuid := auth.uid();
  latest public.content_revisions%rowtype;
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'updated_at' - 'updated_by') = (to_jsonb(old) - 'updated_at' - 'updated_by') then
    return new;
  end if;
  select * into latest from public.content_revisions
    where source = tg_table_name and record_key = item_key order by id desc limit 1;
  -- Autosaves of an unpublished item are merged into one version per 10 minutes.
  if found and tg_table_name <> 'site_content'
     and snapshot->>'status' not in ('published','scheduled')
     and latest.data->>'status' = snapshot->>'status'
     and latest.created_by is not distinct from actor
     and latest.created_at > now() - interval '10 minutes' then
    update public.content_revisions set data = snapshot where id = latest.id;
  else
    insert into public.content_revisions (source, record_key, data, created_by, created_email)
    values (tg_table_name, item_key, snapshot, actor, (select email from auth.users where id = actor));
  end if;
  return new;
end $$;
revoke all on function public.cps_record_revision() from public, anon, authenticated;

drop trigger if exists cps_revision on public.posts;
create trigger cps_revision after insert or update on public.posts for each row execute function public.cps_record_revision();
drop trigger if exists cps_revision on public.events;
create trigger cps_revision after insert or update on public.events for each row execute function public.cps_record_revision();
drop trigger if exists cps_revision on public.site_content;
create trigger cps_revision after insert or update on public.site_content for each row execute function public.cps_record_revision();

-- Keep a starting version of existing content, so the first edit can be undone.
insert into public.content_revisions (source, record_key, data)
select s.source, s.record_key, s.data from (
  select 'posts' as source, id::text as record_key, to_jsonb(p) as data from public.posts p
  union all select 'events', id::text, to_jsonb(e) from public.events e
  union all select 'site_content', content_key, to_jsonb(c) from public.site_content c
) s
where not exists (select 1 from public.content_revisions r where r.source = s.source and r.record_key = s.record_key);

commit;
notify pgrst, 'reload schema';
