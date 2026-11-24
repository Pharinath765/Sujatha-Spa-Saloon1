-- Sujatha Spa & Saloon: one-time website visitor counter setup
-- Run this entire script in Supabase Dashboard > SQL Editor > New query > Run.
-- Counts each customer-facing page load (including refreshes), not unique people.

create table if not exists public.site_visit_counter (
  counter_key text primary key,
  total_visits bigint not null default 0 check (total_visits >= 0)
);

alter table public.site_visit_counter enable row level security;

-- Do not expose direct table access to website visitors.
revoke all on table public.site_visit_counter from anon, authenticated;

create or replace function public.increment_site_visit_counter()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  current_total bigint;
begin
  insert into public.site_visit_counter (counter_key, total_visits)
  values ('all', 1)
  on conflict (counter_key)
  do update set total_visits = public.site_visit_counter.total_visits + 1
  returning total_visits into current_total;

  return current_total;
end;
$$;

revoke all on function public.increment_site_visit_counter() from public;
grant execute on function public.increment_site_visit_counter() to anon, authenticated;
