-- NEUCPS CMS phase 8: roles, permissions, admin accounts and activity log.
-- Run once in the WEBSITE project's SQL Editor, after cms-publishing.sql. Safe to run again.
-- Everyone who is already an admin becomes a super admin, so nobody loses access.
-- The new rules are RESTRICTIVE policies: they only narrow what the existing admin
-- policies allow, so running an older setup file again does not remove them.
do $$
begin
  if to_regclass('public.admin_users') is null or to_regclass('public.site_content') is null
     or to_regclass('public.content_drafts') is null or to_regclass('public.media_assets') is null
     or to_regclass('public.content_revisions') is null then
    raise exception 'Wrong database, or earlier setup is missing: run schema.sql, events.sql, site-content.sql, cms-upgrade.sql, cms-blocks.sql and cms-publishing.sql in the website project first.';
  end if;
end $$;

begin;

-- ---------- Roles ----------
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'admin_users' and column_name = 'role') then
    -- The first default fills existing rows; later rows get the least access.
    alter table public.admin_users add column role text not null default 'super_admin';
    alter table public.admin_users alter column role set default 'author';
  end if;
end $$;
alter table public.admin_users drop constraint if exists admin_users_role_check;
alter table public.admin_users add constraint admin_users_role_check check (role in ('super_admin', 'editor', 'author'));
revoke insert, update, delete, truncate on public.admin_users from anon, authenticated;
-- TRUNCATE is not covered by row-level security.
revoke truncate on public.posts, public.events, public.site_content, public.content_drafts, public.media_assets, public.content_revisions from anon, authenticated;

do $$
begin
  if to_regclass('public.role_permissions') is null then
    create table public.role_permissions (
      role text not null check (role in ('editor', 'author')),
      permission text not null check (permission in ('content.publish', 'content.delete', 'media.delete', 'site.settings', 'activity.view')),
      primary key (role, permission)
    );
    -- Defaults are added only when the table is first created, so later choices are kept.
    insert into public.role_permissions values ('editor', 'content.publish'), ('editor', 'content.delete'), ('editor', 'media.delete');
  end if;
end $$;
alter table public.role_permissions enable row level security;
revoke all on public.role_permissions from anon, authenticated;
grant select on public.role_permissions to authenticated;
drop policy if exists "Admins can read role permissions" on public.role_permissions;
create policy "Admins can read role permissions" on public.role_permissions for select to authenticated using (public.is_cps_admin());

create or replace function public.cps_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.admin_users where user_id = auth.uid()
$$;

-- Super admins can do everything. Managing accounts is never a configurable permission.
create or replace function public.cps_can(p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.cps_role() = 'super_admin', false)
      or exists (select 1 from public.role_permissions where role = public.cps_role() and permission = p_permission)
$$;

create or replace function public.cps_my_access()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('role', public.cps_role(), 'permissions', coalesce((
    select jsonb_agg(p) from unnest(array['content.publish','content.delete','media.delete','site.settings','activity.view']) p
    where public.cps_can(p)), '[]'::jsonb))
$$;

-- Website-wide settings documents need "site.settings".
create or replace function public.cps_is_setting(p_key text)
returns boolean language sql immutable as $$
  select p_key in ('navigation','homepage','homepage-hero','announcement','site-info','seo','redirects','branding','contact','site-image-settings')
$$;

-- ---------- Bulletins and events ----------
do $$
declare t text;
begin
  foreach t in array array['posts', 'events'] loop
    execute format('drop policy if exists "Role limit: create" on public.%I', t);
    execute format($p$create policy "Role limit: create" on public.%I as restrictive for insert to authenticated
      with check (public.cps_can('content.publish') or status in ('draft','in_review'))$p$, t);
    execute format('drop policy if exists "Role limit: change" on public.%I', t);
    execute format($p$create policy "Role limit: change" on public.%I as restrictive for update to authenticated
      using (public.cps_can('content.publish') or status in ('draft','in_review'))
      with check (public.cps_can('content.publish') or status in ('draft','in_review'))$p$, t);
    -- Anyone may delete their own unfinished item. Deleting a public one also needs publish rights.
    execute format('drop policy if exists "Role limit: delete" on public.%I', t);
    execute format($p$create policy "Role limit: delete" on public.%I as restrictive for delete to authenticated
      using ((public.cps_can('content.delete') and (public.cps_can('content.publish') or status not in ('published','scheduled')))
             or (author_id = auth.uid() and status in ('draft','in_review')))$p$, t);
  end loop;
end $$;

-- An item's ID and creator cannot be changed (the creator decides who may delete a draft).
-- Clearing the creator is left to Supabase, when that sign-in account is deleted.
create or replace function public.cps_keep_author()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.id := old.id;
  if new.author_id is distinct from old.author_id and auth.uid() is not null
     and (new.author_id is not null or exists (select 1 from auth.users where id = old.author_id)) then
    new.author_id := old.author_id;
  end if;
  return new;
end $$;
drop trigger if exists cps_keep_author on public.posts;
create trigger cps_keep_author before update on public.posts for each row execute function public.cps_keep_author();
drop trigger if exists cps_keep_author on public.events;
create trigger cps_keep_author before update on public.events for each row execute function public.cps_keep_author();

-- ---------- Published documents (public website) ----------
drop policy if exists "Role limit: create" on public.site_content;
create policy "Role limit: create" on public.site_content as restrictive for insert to authenticated
  with check (public.cps_can(case when public.cps_is_setting(content_key) then 'site.settings' else 'content.publish' end));
drop policy if exists "Role limit: change" on public.site_content;
create policy "Role limit: change" on public.site_content as restrictive for update to authenticated
  using (public.cps_can(case when public.cps_is_setting(content_key) then 'site.settings' else 'content.publish' end))
  with check (public.cps_can(case when public.cps_is_setting(content_key) then 'site.settings' else 'content.publish' end));
-- The CMS never deletes a whole published document.
drop policy if exists "Role limit: delete" on public.site_content;
create policy "Role limit: delete" on public.site_content as restrictive for delete to authenticated
  using (public.cps_role() = 'super_admin');

-- ---------- Private drafts ----------
-- 'autosave:' rows are recovery copies of items that are already public.
create or replace function public.cps_can_draft(p_key text)
returns boolean language sql stable security definer set search_path = public as $$
  select case when public.cps_is_setting(p_key) then public.cps_can('site.settings')
              when p_key like 'autosave:%' then public.cps_can('content.publish')
              else public.is_cps_admin() end
$$;
drop policy if exists "Role limit: create" on public.content_drafts;
create policy "Role limit: create" on public.content_drafts as restrictive for insert to authenticated
  with check (public.cps_can_draft(content_key));
drop policy if exists "Role limit: change" on public.content_drafts;
create policy "Role limit: change" on public.content_drafts as restrictive for update to authenticated
  using (public.cps_can_draft(content_key)) with check (public.cps_can_draft(content_key));
drop policy if exists "Role limit: delete" on public.content_drafts;
create policy "Role limit: delete" on public.content_drafts as restrictive for delete to authenticated
  using (case when content_key like 'autosave:%' then public.cps_can('content.publish') or public.cps_can('content.delete')
              else public.cps_role() = 'super_admin' end);

-- Renaming a document would remove it from the website, or publish it, without a trace.
create or replace function public.cps_keep_key()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and new.content_key is distinct from old.content_key then
    raise exception 'A content document cannot be renamed.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists cps_keep_key on public.site_content;
create trigger cps_keep_key before update on public.site_content for each row execute function public.cps_keep_key();
drop trigger if exists cps_keep_key on public.content_drafts;
create trigger cps_keep_key before update on public.content_drafts for each row execute function public.cps_keep_key();

-- The entries inside a document, with the category each belongs to. Articles inside a
-- volume are listed as "volume>article". Items without an ID are not entries.
create or replace function public.cps_entries(p_key text, p_doc jsonb)
returns table (entry_id text, entry_title text, body jsonb)
language sql immutable as $$
  with lists as (
    select ''::text as grp, ''::text as prefix,
      p_doc -> case p_key when 'editorial-board' then 'members' when 'block-templates' then 'templates' else p_key end as items
    where p_key in ('volumes','books','research','features','editorial-board','authors','programs','block-templates')
    union all
    select c ->> 'slug', '', c -> case p_key when 'readings' then 'articles' else 'videos' end
    from jsonb_array_elements(case when p_key in ('readings','videos') and jsonb_typeof(p_doc -> 'categories') = 'array' then p_doc -> 'categories' else '[]'::jsonb end) c
    union all
    select '', (v ->> 'id') || '>', v -> 'articles'
    from jsonb_array_elements(case when p_key = 'volumes' and jsonb_typeof(p_doc -> 'volumes') = 'array' then p_doc -> 'volumes' else '[]'::jsonb end) v
  ), found as (
    select grp, prefix, e,
      nullif(case when p_key = 'programs' then coalesce(e ->> 'slug', e ->> 'id') else coalesce(e ->> 'id', e ->> 'slug') end, '') as own_id
    from lists, jsonb_array_elements(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) e
    where jsonb_typeof(e) = 'object'
  )
  select prefix || own_id, coalesce(e ->> 'title', e ->> 'name', own_id),
    (case when p_key = 'volumes' and prefix = '' then e - 'articles' else e end) || jsonb_build_object('_category', grp)
  from found where own_id is not null
$$;

-- Without "content.delete", a draft save may not drop any existing entry.
create or replace function public.cps_guard_entries()
returns trigger language plpgsql security definer set search_path = public as $$
declare previous jsonb;
begin
  -- Others are refused by the table's policies; checking here would reveal draft contents.
  if auth.uid() is null or not public.is_cps_admin() or public.cps_can('content.delete') then return new; end if;
  if tg_op = 'UPDATE' then
    previous := old.content;
  else
    previous := coalesce((select content from public.content_drafts where content_key = new.content_key),
                         (select content from public.site_content where content_key = new.content_key));
  end if;
  if exists (select 1 from public.cps_entries(new.content_key, previous) o
             where not exists (select 1 from public.cps_entries(new.content_key, new.content) n where n.entry_id = o.entry_id)) then
    raise exception 'You do not have permission to delete entries.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists cps_guard_entries on public.content_drafts;
create trigger cps_guard_entries before insert or update on public.content_drafts for each row execute function public.cps_guard_entries();

-- ---------- Media ----------
drop policy if exists "Role limit: delete" on public.media_assets;
create policy "Role limit: delete" on public.media_assets as restrictive for delete to authenticated using (public.cps_can('media.delete'));
drop policy if exists "CPS role limit: delete files" on storage.objects;
create policy "CPS role limit: delete files" on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'cps-post-images' or public.cps_can('media.delete'));
-- Overwriting or moving a file would be a way around the delete limit.
drop policy if exists "CPS role limit: change files" on storage.objects;
create policy "CPS role limit: change files" on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'cps-post-images' or public.cps_can('media.delete'))
  with check (bucket_id <> 'cps-post-images' or public.cps_can('media.delete'));

-- A library record cannot be pointed at a different file (deleting it removes that file).
create or replace function public.cps_keep_file()
returns trigger language plpgsql set search_path = public as $$
begin
  new.id := old.id; new.path := old.path; new.url := old.url; new.created_by := old.created_by;
  return new;
end $$;
revoke all on function public.cps_keep_file() from public, anon, authenticated;
drop trigger if exists cps_keep_file on public.media_assets;
create trigger cps_keep_file before update on public.media_assets for each row execute function public.cps_keep_file();

-- The uploader recorded on a new library record is the signed-in user.
create or replace function public.cps_stamp_file()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then new.created_by := auth.uid(); end if;
  return new;
end $$;
revoke all on function public.cps_stamp_file() from public, anon, authenticated;
drop trigger if exists cps_stamp_file on public.media_assets;
create trigger cps_stamp_file before insert on public.media_assets for each row execute function public.cps_stamp_file();

-- ---------- Activity log ----------
create table if not exists public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  item_type text not null,
  item_key text not null,
  title text not null default ''
);
create index if not exists activity_log_recent_idx on public.activity_log (at desc, id desc);
alter table public.activity_log enable row level security;
-- Nobody can write, change or delete entries through the website's API.
revoke all on public.activity_log from anon, authenticated;
grant select on public.activity_log to authenticated;
drop policy if exists "Permitted admins can read activity" on public.activity_log;
create policy "Permitted admins can read activity" on public.activity_log for select to authenticated using (public.cps_can('activity.view'));

create or replace function public.cps_log(p_action text, p_type text, p_key text, p_title text)
returns void language plpgsql security definer set search_path = public as $$
declare recent bigint;
begin
  -- Repeated saves of one item by one person (autosave) count once per 10 minutes.
  -- Edits to public items are never merged, so an earlier entry cannot be overwritten.
  if p_action in ('edited', 'edited draft') then
    select id into recent from (
      select * from public.activity_log where item_type = p_type and item_key = p_key order by id desc limit 1) last
    where last.action = p_action and last.actor_id is not distinct from auth.uid() and last.at > now() - interval '10 minutes';
    if recent is not null then
      update public.activity_log set at = now(), title = coalesce(p_title, '') where id = recent;
      return;
    end if;
  end if;
  insert into public.activity_log (actor_id, actor_email, action, item_type, item_key, title)
  values (auth.uid(), (select email from auth.users where id = auth.uid()), p_action, p_type, p_key, coalesce(p_title, ''));
end $$;

create or replace function public.cps_log_record()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  kind text := case tg_table_name when 'posts' then 'bulletin' else 'event' end;
  row_now jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  verb text;
begin
  if tg_op = 'DELETE' then
    perform public.cps_log('deleted', kind, row_now ->> 'id', row_now ->> 'title');
    return old;
  end if;
  if tg_op = 'INSERT' then
    perform public.cps_log('created', kind, row_now ->> 'id', row_now ->> 'title');
    if new.status not in ('published', 'scheduled', 'in_review') then return new; end if;
  elsif (to_jsonb(new) - 'updated_at' - 'author_id') = (to_jsonb(old) - 'updated_at' - 'author_id') then
    return new;
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    verb := case new.status when 'published' then 'published' when 'scheduled' then 'scheduled' when 'in_review' then 'sent for review'
      when 'archived' then 'archived' when 'cancelled' then 'cancelled'
      else case when old.status in ('published', 'scheduled') then 'unpublished' else 'moved to draft' end end;
  else
    verb := case when new.status in ('published', 'scheduled') then 'edited published item' else 'edited' end;
  end if;
  perform public.cps_log(verb, kind, row_now ->> 'id', row_now ->> 'title');
  return new;
end $$;
drop trigger if exists cps_activity on public.posts;
create trigger cps_activity after insert or update or delete on public.posts for each row execute function public.cps_log_record();
drop trigger if exists cps_activity on public.events;
create trigger cps_activity after insert or update or delete on public.events for each row execute function public.cps_log_record();

create or replace function public.cps_log_document()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  live boolean := tg_table_name = 'site_content';
  doc_key text;
  before jsonb;
  after jsonb;
  item record;
  named integer := 0;
begin
  if tg_op = 'DELETE' then
    if live then perform public.cps_log('deleted', 'page', old.content_key, old.content_key); end if;
    return old;
  end if;
  doc_key := new.content_key;
  if doc_key like 'autosave:%' then return new; end if;
  after := new.content;
  if tg_op = 'UPDATE' then
    before := old.content;
    if before = after then return new; end if;
  elsif not live then
    before := (select content from public.site_content where content_key = doc_key);
    if before = after then return new; end if;
  end if;
  if doc_key = 'block-templates' then
    perform public.cps_log('edited', 'template', doc_key, 'Block templates');
    return new;
  end if;
  if before is not null then
    for item in
      select coalesce(n.entry_id, o.entry_id) as id, coalesce(n.entry_title, o.entry_title) as title,
        case when o.entry_id is null then case when live then 'published' else 'created' end
             when n.entry_id is null then case when live then 'removed from website' else 'deleted' end
             else case when live then 'published' else 'edited' end end as verb
      from public.cps_entries(doc_key, before) o full join public.cps_entries(doc_key, after) n on n.entry_id = o.entry_id
      where o.body is distinct from n.body
    loop
      perform public.cps_log(item.verb, 'entry', doc_key || '/' || item.id, item.title);
      named := named + 1;
    end loop;
    for item in
      select f.key as id, f.value as flag, coalesce((select e.entry_title from public.cps_entries(doc_key, after) e where e.entry_id = f.key), f.key) as title
      from jsonb_each_text(case when jsonb_typeof(after -> '_workflow') = 'object' then after -> '_workflow' else '{}'::jsonb end) f
      where f.value is distinct from (before -> '_workflow' ->> f.key)
    loop
      perform public.cps_log(case item.flag when 'in_review' then 'sent for review' else 'archived' end, 'entry', doc_key || '/' || item.id, item.title);
      named := named + 1;
    end loop;
  end if;
  -- Page text, settings, category and ordering changes are logged against the document.
  if named = 0 then
    perform public.cps_log(case when live then 'published' else 'edited draft' end, case when public.cps_is_setting(doc_key) then 'setting' else 'page' end, doc_key, doc_key);
  end if;
  return new;
end $$;
drop trigger if exists cps_activity on public.site_content;
create trigger cps_activity after insert or update or delete on public.site_content for each row execute function public.cps_log_document();
-- Drafts are logged on UPDATE and on a real first INSERT (an upsert that updates does not fire AFTER INSERT).
drop trigger if exists cps_activity on public.content_drafts;
create trigger cps_activity after insert or update on public.content_drafts for each row execute function public.cps_log_document();

create or replace function public.cps_log_media()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then perform public.cps_log('deleted', 'media', old.id::text, old.name); return old; end if;
  perform public.cps_log(case when tg_op = 'INSERT' then 'uploaded' else 'edited' end, 'media', new.id::text, new.name);
  return new;
end $$;
drop trigger if exists cps_activity on public.media_assets;
create trigger cps_activity after insert or update or delete on public.media_assets for each row execute function public.cps_log_media();

create or replace function public.cps_log_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then perform public.cps_log('removed admin', 'account', old.user_id::text, old.email); return old; end if;
  if tg_op = 'INSERT' then perform public.cps_log('added admin as ' || new.role, 'account', new.user_id::text, new.email);
  elsif new.role is distinct from old.role then perform public.cps_log('changed role to ' || new.role, 'account', new.user_id::text, new.email);
  end if;
  return new;
end $$;
drop trigger if exists cps_activity on public.admin_users;
create trigger cps_activity after insert or update or delete on public.admin_users for each row execute function public.cps_log_admin();

-- ---------- Account management (super admins only) ----------
create or replace function public.cps_require_super()
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.cps_role() is distinct from 'super_admin' then
    raise exception 'Only a super admin can manage accounts and permissions.' using errcode = '42501';
  end if;
end $$;

create or replace function public.cps_list_admins()
returns table (user_id uuid, email text, role text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  perform public.cps_require_super();
  return query select a.user_id, a.email, a.role, a.created_at from public.admin_users a order by a.created_at, a.email;
end $$;

-- Gives an existing sign-in account a role. Passwords stay in Supabase Authentication.
create or replace function public.cps_set_admin(p_email text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare target uuid; target_email text; matches integer;
begin
  -- The lock makes the "last super admin" check safe when two people act at once.
  lock table public.admin_users in share row exclusive mode;
  perform public.cps_require_super();
  if p_role is null or p_role not in ('super_admin', 'editor', 'author') then raise exception 'Unknown role.'; end if;
  select count(*) into matches from auth.users u where lower(u.email) = lower(trim(p_email));
  if matches = 0 then raise exception 'No sign-in account uses that email. Create or invite it in Supabase → Authentication → Users first.'; end if;
  if matches > 1 then raise exception 'More than one sign-in account uses that email. Resolve this in Supabase first.'; end if;
  select u.id, u.email into target, target_email from auth.users u where lower(u.email) = lower(trim(p_email));
  -- With open sign-up, someone else could register an invited address first.
  if not exists (select 1 from public.admin_users a where a.user_id = target)
     and exists (select 1 from auth.users u where u.id = target and u.email_confirmed_at is null) then
    raise exception 'That account has not confirmed its email yet. Ask them to accept the invitation first.';
  end if;
  if p_role <> 'super_admin' and exists (select 1 from public.admin_users a where a.user_id = target and a.role = 'super_admin')
     and (select count(*) from public.admin_users a where a.role = 'super_admin') <= 1 then
    raise exception 'This is the only super admin. Make someone else a super admin first.';
  end if;
  update public.admin_users a set role = p_role where a.user_id = target;
  if not found then insert into public.admin_users (user_id, email, role) values (target, target_email, p_role); end if;
end $$;

create or replace function public.cps_remove_admin(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  lock table public.admin_users in share row exclusive mode;
  perform public.cps_require_super();
  if p_user = auth.uid() then raise exception 'You cannot remove your own access. Ask another super admin.'; end if;
  delete from public.admin_users where user_id = p_user;
  if not found then raise exception 'That admin no longer exists. Reload the page.'; end if;
end $$;

create or replace function public.cps_set_permissions(p_role text, p_permissions text[])
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.cps_require_super();
  if p_role is null or p_role not in ('editor', 'author') then raise exception 'Only the Editor and Author roles can be configured.'; end if;
  delete from public.role_permissions where role = p_role;
  insert into public.role_permissions (role, permission) select p_role, p from (select distinct unnest(coalesce(p_permissions, '{}')) p) x;
  perform public.cps_log('changed permissions', 'permissions', p_role,
    p_role || ': ' || coalesce(nullif(array_to_string(p_permissions, ', '), ''), 'none'));
end $$;

-- Internal helpers cannot be called through the API; only signed-in users reach the rest.
revoke all on function public.cps_log(text, text, text, text), public.cps_log_record(), public.cps_log_document(), public.cps_log_media(),
  public.cps_log_admin(), public.cps_guard_entries(), public.cps_keep_author(), public.cps_keep_key(), public.cps_require_super() from public, anon, authenticated;
revoke all on function public.cps_role(), public.cps_can(text), public.cps_can_draft(text), public.cps_my_access(), public.cps_list_admins(),
  public.cps_set_admin(text, text), public.cps_remove_admin(uuid), public.cps_set_permissions(text, text[]) from public, anon;
grant execute on function public.cps_role(), public.cps_can(text), public.cps_can_draft(text), public.cps_my_access(), public.cps_list_admins(),
  public.cps_set_admin(text, text), public.cps_remove_admin(uuid), public.cps_set_permissions(text, text[]) to authenticated;

commit;
notify pgrst, 'reload schema';
