-- NEUCPS CMS phase 4: content blocks for bulletin posts.
-- Run once in the WEBSITE project's SQL Editor, after cms-upgrade.sql.
-- Additive only and safe to run again. Section pages and templates need no change.
do $$
begin
  if to_regclass('public.posts') is null or to_regclass('public.content_drafts') is null then
    raise exception 'Wrong database, or earlier setup is missing: run schema.sql and cms-upgrade.sql in the website project first.';
  end if;
  alter table public.posts add column if not exists blocks jsonb not null default '[]'::jsonb;
end $$;
notify pgrst, 'reload schema';
