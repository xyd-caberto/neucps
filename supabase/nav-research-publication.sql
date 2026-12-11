-- NEU CPS: navigation and content structure revision.
-- Run once in the Supabase SQL Editor. Safe to run again: it changes nothing once applied.
--
-- 1. Moves the saved header menus to the current structure: Bulletin (News, Upcoming Events) and
--    Research and Publication (Research, Kaningningan Journal, Books, Insights, Features). It also
--    fixes menus saved by the first version of this script (News and Upcoming Events as separate menus).
--    Other menus and any footer links are left as they are. Both the published copy (site_content)
--    and the private draft copy (content_drafts) are updated.
-- 2. Lets the delete-permission check see entries in the new Research and Features lists.
--
-- Nothing is deleted. The Readings document ("readings") is NOT touched: Insights shows the same
-- records, in one list. Menu links that still point at /readings are sent to /insights by the site.

create or replace function public.cps_nav_upgrade(p_menus jsonb)
returns jsonb language plpgsql immutable as $$
declare
  m jsonb; out jsonb := '[]'::jsonb; bulletin_done boolean := false;
  has_rp boolean; stale boolean;
  bul jsonb := '{"key":"bulletin","label":"Bulletin","items":[{"label":"News","href":"/bulletin.html#news"},{"label":"Upcoming Events","href":"/events"}]}';
  rp jsonb := '{"key":"research-publication","label":"Research and Publication","items":[
    {"label":"Research","href":"/research"},{"label":"Kaningningan Journal","href":"/publication"},
    {"label":"Books","href":"/publication/books"},{"label":"Insights","href":"/insights"},{"label":"Features","href":"/features"}]}';
begin
  if jsonb_typeof(p_menus) is distinct from 'array' then return p_menus; end if;
  has_rp := exists (select 1 from jsonb_array_elements(p_menus) e where e ->> 'key' = 'research-publication');
  stale := exists (select 1 from jsonb_array_elements(p_menus) e where e ->> 'key' in ('readings','news','events'))
        or (not has_rp and exists (select 1 from jsonb_array_elements(p_menus) e where e ->> 'key' = 'publication'))
        or exists (select 1 from jsonb_array_elements(p_menus) e where e ->> 'key' = 'bulletin'
                   and not (e -> 'items') @> '[{"href":"/events"}]');
  if not stale then return p_menus; end if;
  for m in select * from jsonb_array_elements(p_menus) loop
    if m ->> 'key' in ('readings','events') then continue;
    elsif m ->> 'key' in ('news','bulletin') then
      if bulletin_done then continue; end if;
      bulletin_done := true;
      if m ->> 'key' = 'bulletin' and (m -> 'items') @> '[{"href":"/events"}]' then out := out || jsonb_build_array(m);
      else out := out || jsonb_build_array(bul); end if;
    elsif m ->> 'key' = 'publication' then
      if not has_rp then out := out || jsonb_build_array(rp); end if;
    else out := out || jsonb_build_array(m);
    end if;
  end loop;
  if not has_rp and not exists (select 1 from jsonb_array_elements(out) e where e ->> 'key' = 'research-publication') then
    out := out || jsonb_build_array(rp);
  end if;
  return out;
end $$;

update public.site_content
   set content = jsonb_set(content, '{menus}', public.cps_nav_upgrade(content -> 'menus')), updated_at = now()
 where content_key = 'navigation' and public.cps_nav_upgrade(content -> 'menus') is distinct from content -> 'menus';

update public.content_drafts
   set content = jsonb_set(content, '{menus}', public.cps_nav_upgrade(content -> 'menus')), updated_at = now()
 where content_key = 'navigation' and public.cps_nav_upgrade(content -> 'menus') is distinct from content -> 'menus';

drop function public.cps_nav_upgrade(jsonb);

-- Same function as in cms-roles.sql, with the Research and Features lists added.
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
