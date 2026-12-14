-- NEUCPS Digital Publications: database, storage and access rules.
-- Run once in the WEBSITE project's SQL Editor, after cms-roles.sql. Safe to run again.
-- REVIEW FIRST: nothing here changes an existing table, policy or bucket. It only ADDS
--   * table public.publications            (metadata + storage references)
--   * table public.publication_readers     (who may open restricted publications)
--   * private bucket cps-publications      (the PDFs)
--   * extra policies, all scoped to the new table / new bucket
-- Rollback: see the commented block at the end.
do $$
begin
  if to_regclass('public.admin_users') is null or to_regprocedure('public.cps_can(text)') is null then
    raise exception 'Run schema.sql and cms-roles.sql first (this is the website project?).';
  end if;
end $$;

begin;

-- ---------- Publications ----------
create table if not exists public.publications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  subtitle text not null default '',
  authors text[] not null default '{}',
  editors text[] not null default '{}',
  abstract text not null default '',
  pub_type text not null default 'article'
    check (pub_type in ('journal', 'journal_issue', 'research_paper', 'article', 'other')),
  pub_year integer check (pub_year between 1800 and 2200),
  volume text not null default '',
  issue text not null default '',
  doi text not null default '',
  keywords text[] not null default '{}',
  category text not null default '',
  cover_path text,                              -- path inside the existing public image bucket cps-post-images
  pdf_path text,                                -- path inside the private bucket cps-publications
  pdf_size bigint check (pdf_size is null or pdf_size >= 0),
  pdf_sha256 text,                              -- lets the CMS warn about an accidental duplicate upload
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  access text not null default 'public' check (access in ('public', 'restricted')),
  allow_download boolean not null default false,
  published_at date,
  search_text text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A PDF path always lives under this publication's own folder.
  constraint publications_pdf_path_folder check (pdf_path is null or pdf_path like id::text || '/%')
);

create index if not exists publications_feed_idx on public.publications (status, access, published_at desc nulls last);
create index if not exists publications_year_idx on public.publications (pub_year);
create index if not exists publications_type_idx on public.publications (pub_type);
create index if not exists publications_search_idx on public.publications using gin (to_tsvector('simple', search_text));
create unique index if not exists publications_pdf_sha_idx on public.publications (pdf_sha256) where pdf_sha256 is not null;

create or replace function public.publications_before_write()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.search_text := lower(concat_ws(' ', new.title, new.subtitle, array_to_string(new.authors, ' '),
    array_to_string(new.editors, ' '), array_to_string(new.keywords, ' '), new.doi, new.category, new.abstract));
  if new.status = 'published' and new.published_at is null then new.published_at := current_date; end if;
  if tg_op = 'INSERT' and new.created_by is null then new.created_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists publications_before_write on public.publications;
create trigger publications_before_write before insert or update on public.publications
  for each row execute function public.publications_before_write();

-- ---------- Readers (for restricted publications) ----------
create table if not exists public.publication_readers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function public.cps_is_reader()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.publication_readers where user_id = (select auth.uid()))
$$;
revoke all on function public.cps_is_reader() from public;
grant execute on function public.cps_is_reader() to anon, authenticated;

-- May the signed-in user open this file in the private bucket? Used by the storage policy.
create or replace function public.cps_can_read_publication_file(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_cps_admin() or exists (
    select 1 from public.publications p
    where p.pdf_path = p_name and p.status = 'published'
      and (p.access = 'public' or (p.access = 'restricted' and public.cps_is_reader())))
$$;
revoke all on function public.cps_can_read_publication_file(text) from public;
grant execute on function public.cps_can_read_publication_file(text) to anon, authenticated;

-- ---------- Row level security: publications ----------
alter table public.publications enable row level security;
revoke all on public.publications from anon, authenticated;
revoke truncate on public.publications from anon, authenticated;
grant select on public.publications to anon, authenticated;
grant insert, update, delete on public.publications to authenticated;

drop policy if exists "Public can read published public publications" on public.publications;
create policy "Public can read published public publications" on public.publications
  for select to anon, authenticated using (status = 'published' and access = 'public');
drop policy if exists "Readers can read published restricted publications" on public.publications;
create policy "Readers can read published restricted publications" on public.publications
  for select to authenticated using (status = 'published' and access = 'restricted' and public.cps_is_reader());
drop policy if exists "Admins can read all publications" on public.publications;
create policy "Admins can read all publications" on public.publications for select to authenticated using (public.is_cps_admin());
drop policy if exists "Admins can create publications" on public.publications;
create policy "Admins can create publications" on public.publications for insert to authenticated with check (public.is_cps_admin());
drop policy if exists "Admins can update publications" on public.publications;
create policy "Admins can update publications" on public.publications for update to authenticated
  using (public.is_cps_admin()) with check (public.is_cps_admin());
drop policy if exists "Admins can delete publications" on public.publications;
create policy "Admins can delete publications" on public.publications for delete to authenticated using (public.is_cps_admin());

-- Role limits, same rules as posts and events: authors work on drafts only.
drop policy if exists "Role limit: create" on public.publications;
create policy "Role limit: create" on public.publications as restrictive for insert to authenticated
  with check (public.cps_can('content.publish') or status = 'draft');
drop policy if exists "Role limit: change" on public.publications;
create policy "Role limit: change" on public.publications as restrictive for update to authenticated
  using (public.cps_can('content.publish') or status = 'draft')
  with check (public.cps_can('content.publish') or status = 'draft');
drop policy if exists "Role limit: delete" on public.publications;
create policy "Role limit: delete" on public.publications as restrictive for delete to authenticated
  using (public.cps_can('content.delete') and (public.cps_can('content.publish') or status <> 'published'));

-- ---------- Row level security: readers (super admins manage, a reader sees only themselves) ----------
alter table public.publication_readers enable row level security;
revoke all on public.publication_readers from anon, authenticated;
revoke truncate on public.publication_readers from anon, authenticated;
grant select, insert, delete on public.publication_readers to authenticated;
drop policy if exists "Readers see their own row" on public.publication_readers;
create policy "Readers see their own row" on public.publication_readers for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Super admins read readers" on public.publication_readers;
create policy "Super admins read readers" on public.publication_readers for select to authenticated using (public.cps_role() = 'super_admin');
drop policy if exists "Super admins add readers" on public.publication_readers;
create policy "Super admins add readers" on public.publication_readers for insert to authenticated with check (public.cps_role() = 'super_admin');
drop policy if exists "Super admins remove readers" on public.publication_readers;
create policy "Super admins remove readers" on public.publication_readers for delete to authenticated using (public.cps_role() = 'super_admin');

-- ---------- Storage: a PRIVATE bucket just for PDFs ----------
-- file_size_limit is left unset so the project plan's own limit applies.
insert into storage.buckets (id, name, public, allowed_mime_types)
values ('cps-publications', 'cps-publications', false, array['application/pdf'])
on conflict (id) do update set public = false, allowed_mime_types = array['application/pdf'];

drop policy if exists "Publication PDFs: read allowed files" on storage.objects;
create policy "Publication PDFs: read allowed files" on storage.objects for select to anon, authenticated
  using (bucket_id = 'cps-publications' and public.cps_can_read_publication_file(name));
drop policy if exists "Publication PDFs: admins upload" on storage.objects;
create policy "Publication PDFs: admins upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'cps-publications' and public.is_cps_admin());
drop policy if exists "Publication PDFs: admins replace" on storage.objects;
create policy "Publication PDFs: admins replace" on storage.objects for update to authenticated
  using (bucket_id = 'cps-publications' and public.is_cps_admin() and public.cps_can('content.publish'))
  with check (bucket_id = 'cps-publications' and public.is_cps_admin() and public.cps_can('content.publish'));
drop policy if exists "Publication PDFs: admins delete" on storage.objects;
create policy "Publication PDFs: admins delete" on storage.objects for delete to authenticated
  using (bucket_id = 'cps-publications' and public.is_cps_admin() and public.cps_can('content.delete'));

commit;

-- ---------- Rollback (run only to undo; deletes publication data and uploaded PDFs) ----------
-- begin;
--   drop policy if exists "Publication PDFs: read allowed files" on storage.objects;
--   drop policy if exists "Publication PDFs: admins upload" on storage.objects;
--   drop policy if exists "Publication PDFs: admins replace" on storage.objects;
--   drop policy if exists "Publication PDFs: admins delete" on storage.objects;
--   -- empty the bucket in Dashboard > Storage first, then:
--   delete from storage.buckets where id = 'cps-publications';
--   drop table if exists public.publication_readers;
--   drop table if exists public.publications;
--   drop function if exists public.cps_can_read_publication_file(text);
--   drop function if exists public.cps_is_reader();
--   drop function if exists public.publications_before_write();
-- commit;
