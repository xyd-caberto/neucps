-- OPTIONAL clean-up of the retired "Digital Publications" feature. The website no longer uses any of this.
-- Review only: nothing below the checks is active. Back up the database first.

-- 1. Check what exists and whether anything is worth keeping.
select count(*) as publications from public.publications;
select count(*) as approved_readers from public.publication_readers;
select name, (select count(*) from storage.objects o where o.bucket_id = b.id) as files from storage.buckets b where b.id = 'cps-publications';

-- 2. Remove. Use the commented ROLLBACK block at the end of supabase/publications.sql: it lists every policy,
--    function, table and the bucket in the right order. Delete the bucket's files from Storage in the
--    Supabase dashboard first (Supabase refuses to remove a bucket that still has files).
