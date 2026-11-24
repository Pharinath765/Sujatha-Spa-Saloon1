-- Run in Supabase SQL Editor. Insert admin's UUID only after creating their account in Supabase Auth.
create table if not exists public.salon_admins (user_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.site_content (id text primary key, content jsonb not null default '{}'::jsonb);
alter table public.salon_admins enable row level security;
alter table public.site_content enable row level security;
create policy "Public read salon content" on public.site_content for select to anon,authenticated using (true);
create policy "Admin update salon content" on public.site_content for update to authenticated using (exists(select 1 from public.salon_admins where user_id=auth.uid())) with check (exists(select 1 from public.salon_admins where user_id=auth.uid()));
-- IMPORTANT: paste the contents of data.json as JSON into site_content.content using Supabase Table Editor;
-- set id = main. After creating an Auth user, run:
-- insert into public.salon_admins(user_id) values ('YOUR-ADMIN-AUTH-UUID');
