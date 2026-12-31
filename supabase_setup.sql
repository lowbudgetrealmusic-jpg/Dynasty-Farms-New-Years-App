-- DFC Worldwide Command Centre: Supabase database setup / update.
-- Safe to run against the existing DFC project. Never place service_role keys in the website.

create extension if not exists pgcrypto;

create table if not exists public.dfc_staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  role text not null default 'staff',
  title text,
  created_at timestamptz not null default now()
);

alter table public.dfc_staff_profiles
  add column if not exists title text;

-- Support the DFC family login while keeping it outside staff-management roles.
alter table public.dfc_staff_profiles
  drop constraint if exists dfc_staff_profiles_role_check;
alter table public.dfc_staff_profiles
  add constraint dfc_staff_profiles_role_check
  check (role in ('owner','manager','staff','family'));

create table if not exists public.dfc_members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text not null,
  country text not null,
  timezone text not null,
  notes text default '',
  created_at timestamptz not null default now()
);

alter table public.dfc_staff_profiles enable row level security;
alter table public.dfc_members enable row level security;

-- Remove older policies on these two tables before installing the intended rules.
-- PostgreSQL combines permissive policies with OR, so leaving an older policy
-- in place could accidentally grant more access than the rules below.
do $$
declare pol record;
begin
  for pol in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('dfc_staff_profiles','dfc_members')
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;
end $$;

drop policy if exists "Staff can read staff directory" on public.dfc_staff_profiles;
create policy "Staff can read staff directory"
  on public.dfc_staff_profiles for select to authenticated using (true);

drop policy if exists "Authenticated staff can read members" on public.dfc_members;
create policy "Authenticated staff can read members"
  on public.dfc_members for select to authenticated
  using (exists (
    select 1 from public.dfc_staff_profiles p where p.id = auth.uid()
  ));

drop policy if exists "Authenticated staff can add members" on public.dfc_members;
create policy "Authenticated staff can add members"
  on public.dfc_members for insert to authenticated
  with check (exists (
    select 1 from public.dfc_staff_profiles p
    where p.id = auth.uid() and p.role in ('owner','manager','staff')
  ));

drop policy if exists "Owners and managers can remove members" on public.dfc_members;
create policy "Owners and managers can remove members"
  on public.dfc_members for delete to authenticated
  using (exists (
    select 1 from public.dfc_staff_profiles p
    where p.id = auth.uid() and p.role in ('owner','manager')
  ));

-- Set the display titles for the existing profiles, if present.
update public.dfc_staff_profiles
set title = case lower(username)
  when 'zombi3' then 'Owner'
  when 'dk' then 'Owner'
  when 'roc' then 'Chief Operating Officer'
  when 'haydz' then 'Direct Executive'
  when 'ari' then 'Zombi3’s Wife'
  else coalesce(title, initcap(role))
end
where lower(username) in ('zombi3','dk','roc','haydz','ari');

-- Add dfc_members to Realtime only if it is not already published.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'dfc_members'
  ) then
    alter publication supabase_realtime add table public.dfc_members;
  end if;
end $$;


-- Explicit SQL privileges are required in addition to RLS policies.
-- These grants fix "permission denied for table dfc_members" for signed-in users.
grant usage on schema public to authenticated;
grant select on public.dfc_staff_profiles to authenticated;
grant select, insert, delete on public.dfc_members to authenticated;

-- Anonymous visitors do not get database-table access. Their guest access is
-- limited to the public Realtime voice/video/chat room in the website.
