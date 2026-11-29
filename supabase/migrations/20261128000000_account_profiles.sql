-- Usernames and mandatory first-login setup for provisioned accounts.
create table if not exists public.produce_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9_]{2,31}$'),
  email text,
  email_required boolean not null default false,
  password_change_required boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.produce_profiles enable row level security;

drop policy if exists "users read their own profile" on public.produce_profiles;
create policy "users read their own profile"
  on public.produce_profiles
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create index if not exists produce_profiles_username_idx on public.produce_profiles (username);

-- Every normal signup supplies a username in user metadata. Older users receive
-- a unique generated username; email login continues to work for everyone.
create or replace function public.create_produce_profile()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  requested text := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  needs_email boolean := coalesce(new.raw_user_meta_data ->> 'email_required', 'false') = 'true';
begin
  if requested !~ '^[a-z0-9][a-z0-9_]{2,31}$' then
    requested := 'user_' || substr(replace(new.id::text, '-', ''), 1, 16);
  end if;
  insert into public.produce_profiles (user_id, username, email, email_required, password_change_required)
  values (
    new.id,
    requested,
    case when needs_email then null else new.email end,
    needs_email,
    coalesce(new.raw_user_meta_data ->> 'password_change_required', 'false') = 'true'
  )
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists produce_on_auth_user_created on auth.users;
create trigger produce_on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_produce_profile();

insert into public.produce_profiles (user_id, username, email)
select id, 'user_' || substr(replace(id::text, '-', ''), 1, 16), email
from auth.users
on conflict (user_id) do nothing;
