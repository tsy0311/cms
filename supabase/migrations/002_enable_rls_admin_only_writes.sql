-- Server-side admin authorization and row level security.
--
-- Admins are Supabase Auth users listed in public.admin_users. Add one from the
-- SQL editor or a migration (never from the browser):
--   insert into public.admin_users (user_id) values ('<auth user uuid>');

-- 1. Admin membership. Not readable or writable through the API roles.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated;

-- 2. Role check evaluated in the database for the caller's JWT.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 3. Products: public storefront read, admin-only writes.
alter table public.products enable row level security;

drop policy if exists products_public_read on public.products;
create policy products_public_read on public.products
  for select to anon, authenticated
  using (true);

drop policy if exists products_admin_insert on public.products;
create policy products_admin_insert on public.products
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists products_admin_update on public.products;
create policy products_admin_update on public.products
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists products_admin_delete on public.products;
create policy products_admin_delete on public.products
  for delete to authenticated
  using ((select public.is_admin()));

-- 4. Pin the trigger function's search_path (Supabase advisor: function_search_path_mutable).
alter function public.update_updated_at_column() set search_path = '';
