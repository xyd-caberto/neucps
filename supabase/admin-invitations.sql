-- NEU CPS: secure admin invitations from the dashboard.
-- Run once in the WEBSITE Supabase project's SQL Editor.
begin;

create table if not exists public.cps_pending_admin_invites (
  email text primary key,
  role text not null check (role in ('super_admin', 'editor', 'author')),
  invited_by uuid not null,
  created_at timestamptz not null default now()
);

alter table public.cps_pending_admin_invites enable row level security;
revoke all on public.cps_pending_admin_invites from public, anon, authenticated;
grant all on public.cps_pending_admin_invites to service_role;

create or replace function public.cps_accept_admin_invitation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare invited_role text;
begin
  if new.email is null or new.email_confirmed_at is null then return new; end if;

  select role into invited_role
  from public.cps_pending_admin_invites
  where lower(email) = lower(new.email)
  for update;

  if invited_role is not null then
    insert into public.admin_users (user_id, email, role)
    values (new.id, new.email, invited_role)
    on conflict (user_id) do update
      set email = excluded.email, role = excluded.role;

    delete from public.cps_pending_admin_invites
    where lower(email) = lower(new.email);
  end if;

  return new;
end;
$$;

drop trigger if exists cps_accept_admin_invitation on auth.users;
create trigger cps_accept_admin_invitation
after update of email_confirmed_at on auth.users
for each row
when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function public.cps_accept_admin_invitation();

revoke all on function public.cps_accept_admin_invitation() from public, anon, authenticated;

commit;
