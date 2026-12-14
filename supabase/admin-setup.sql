-- =====================================================================
-- Admin dashboard setup (run ONCE in Supabase → SQL Editor → New query)
--
-- What it does:
--   1. Makes an "admin_users" list. Only people on this list can change
--      the website. Visitors can still READ everything, as before.
--   2. Adds a "site_contact" table so the Contact page text can be edited.
--   3. Resets the security rules (RLS) on every website table:
--        everyone      → can read
--        admins only   → can add / change / delete
--   4. Same for uploaded files (Storage): only admins can upload/replace/delete.
--   5. Puts YOUR account on the admin list.
--
-- Safe to run again: it cleans up and recreates the same rules each time.
-- BEFORE running: replace  YOUR-EMAIL@example.com  at the bottom with the
-- email of the user you created in Authentication → Users.
-- =====================================================================


-- 1. Admin list -------------------------------------------------------
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
-- (no policies on purpose: nobody can read or change this list from the website)

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;


-- 2. Contact page text --------------------------------------------------
create table if not exists public.site_contact (
  id int primary key default 1 check (id = 1),   -- always exactly one row
  intro text not null default 'For inquiries about artwork, commissions, or exhibitions:',
  email text not null default 'xileicecichen@gmail.com',
  instagram text not null default 'xilei_ceci_chen',
  updated_at timestamptz not null default now()
);
insert into public.site_contact (id) values (1) on conflict (id) do nothing;


-- 3. Table rules: everyone reads, only admins write ----------------------
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'projects', 'artworks', 'artist_statement',
    'cv_categories', 'cv_items', 'site_contact'
  ] loop
    if to_regclass('public.' || t) is null then
      raise notice 'table % not found, skipped', t;
      continue;
    end if;

    -- remove old rules (some may have allowed anyone to write)
    for p in select policyname from pg_policies
             where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;

    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Anyone can read" on public.%I for select using (true)', t);
    execute format('create policy "Admins can insert" on public.%I for insert to authenticated with check (public.is_admin())', t);
    execute format('create policy "Admins can update" on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('create policy "Admins can delete" on public.%I for delete to authenticated using (public.is_admin())', t);
  end loop;
end $$;


-- 4. File rules (Storage) -----------------------------------------------
-- Public buckets stay publicly viewable through their links.
-- Remove any old rule that let people upload / change / delete files:
do $$
declare
  p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects'
             and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL') loop
    execute format('drop policy %I on storage.objects', p.policyname);
  end loop;
end $$;

drop policy if exists "Admins can list site files"   on storage.objects;
drop policy if exists "Admins can upload site files" on storage.objects;
drop policy if exists "Admins can update site files" on storage.objects;
drop policy if exists "Admins can delete site files" on storage.objects;

create policy "Admins can list site files" on storage.objects
  for select to authenticated
  using (bucket_id in ('portfolio-images', 'event-photos', 'graduation-photos', 'documents') and public.is_admin());

create policy "Admins can upload site files" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('portfolio-images', 'event-photos', 'graduation-photos', 'documents') and public.is_admin());

create policy "Admins can update site files" on storage.objects
  for update to authenticated
  using (bucket_id in ('portfolio-images', 'event-photos', 'graduation-photos', 'documents') and public.is_admin())
  with check (bucket_id in ('portfolio-images', 'event-photos', 'graduation-photos', 'documents') and public.is_admin());

create policy "Admins can delete site files" on storage.objects
  for delete to authenticated
  using (bucket_id in ('portfolio-images', 'event-photos', 'graduation-photos', 'documents') and public.is_admin());


-- 5. Make YOUR account an admin  ← change the email! ------------------------
insert into public.admin_users (user_id)
select id from auth.users where email = 'YOUR-EMAIL@example.com'
on conflict do nothing;

-- Check: this should show one row with your email.
select u.email, a.created_at as admin_since
from public.admin_users a join auth.users u on u.id = a.user_id;
