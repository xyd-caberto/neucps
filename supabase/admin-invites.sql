-- NEUCPS: email invitations for new admins.
-- Run once in the WEBSITE project's SQL Editor, after cms-roles.sql. Safe to run again.
-- Used by the "invite-admin" Edge Function (supabase/functions/invite-admin).
do $$
begin
  if to_regclass('public.admin_users') is null or to_regprocedure('public.cps_require_super()') is null then
    raise exception 'Wrong database, or earlier setup is missing: run cms-roles.sql in the website project first.';
  end if;
end $$;

begin;

-- What an invitation to this address would mean:
--   'new'     no sign-in account yet
--   'pending' invited before and has never accepted, so the email may be sent again
--   'exists'  any other account (including one somebody registered but never confirmed)
create or replace function public.cps_invite_state(p_email text)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform public.cps_require_super();
  if not exists (select 1 from auth.users u where lower(u.email) = lower(trim(p_email))) then return 'new'; end if;
  if exists (select 1 from auth.users u where lower(u.email) = lower(trim(p_email))
             and (u.invited_at is null or u.email_confirmed_at is not null or u.last_sign_in_at is not null)) then
    return 'exists';
  end if;
  return 'pending';
end $$;

-- Gives a just-invited account its role. It only works for an invitation nobody has accepted yet.
-- Super admin is not offered: promote the person after they have signed in.
create or replace function public.cps_set_invited_admin(p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare target_email text;
begin
  lock table public.admin_users in share row exclusive mode;
  perform public.cps_require_super();
  if p_role is null or p_role not in ('editor', 'author') then raise exception 'Invite people as Editor or Author.'; end if;
  select u.email into target_email from auth.users u
    where u.id = p_user and u.invited_at is not null and u.email_confirmed_at is null and u.last_sign_in_at is null;
  if target_email is null then raise exception 'That account is not waiting on an invitation.'; end if;
  update public.admin_users a set role = p_role where a.user_id = p_user and a.role <> 'super_admin';
  if not found and not exists (select 1 from public.admin_users a where a.user_id = p_user) then
    insert into public.admin_users (user_id, email, role) values (p_user, target_email, p_role);
  end if;
end $$;

-- An invitation nobody has accepted must never count as a super admin: otherwise the last
-- working super admin could step down and leave nobody able to manage accounts.
create or replace function public.cps_super_must_be_confirmed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.role = 'super_admin'
     and exists (select 1 from auth.users u where u.id = new.user_id and u.email_confirmed_at is null) then
    raise exception 'Ask them to accept the invitation before making them a super admin.';
  end if;
  return new;
end $$;
drop trigger if exists cps_super_confirmed on public.admin_users;
create trigger cps_super_confirmed before insert or update on public.admin_users
  for each row execute function public.cps_super_must_be_confirmed();

revoke all on function public.cps_super_must_be_confirmed() from public, anon, authenticated;
revoke all on function public.cps_invite_state(text), public.cps_set_invited_admin(uuid, text) from public, anon;
grant execute on function public.cps_invite_state(text), public.cps_set_invited_admin(uuid, text) to authenticated;

commit;
notify pgrst, 'reload schema';
