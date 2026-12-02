create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.episodes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default 'Magamba FM',
  storage_path text not null unique,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.episodes enable row level security;

create or replace function public.is_station_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_station_admin() from public, anon;
grant execute on function public.is_station_admin() to authenticated;

grant select on public.episodes to anon, authenticated;
grant insert, update, delete on public.episodes to authenticated;
grant select on public.admin_users to authenticated;

drop policy if exists "Admins can view their own admin record" on public.admin_users;
create policy "Admins can view their own admin record"
  on public.admin_users for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Anyone can read published episodes" on public.episodes;
create policy "Anyone can read published episodes"
  on public.episodes for select to anon, authenticated
  using (published);

drop policy if exists "Admins can add episodes" on public.episodes;
create policy "Admins can add episodes"
  on public.episodes for insert to authenticated
  with check ((select public.is_station_admin()));

drop policy if exists "Admins can edit episodes" on public.episodes;
create policy "Admins can edit episodes"
  on public.episodes for update to authenticated
  using ((select public.is_station_admin()))
  with check ((select public.is_station_admin()));

drop policy if exists "Admins can remove episodes" on public.episodes;
create policy "Admins can remove episodes"
  on public.episodes for delete to authenticated
  using ((select public.is_station_admin()));

insert into storage.buckets (id, name, public, file_size_limit)
values ('magamba-episodes', 'Magamba FM episodes', true, 5368709120)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists "Admins can upload Magamba episodes" on storage.objects;
create policy "Admins can upload Magamba episodes"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'magamba-episodes'
    and (select public.is_station_admin())
  );

drop policy if exists "Admins can remove Magamba episodes" on storage.objects;
create policy "Admins can remove Magamba episodes"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'magamba-episodes'
    and (select public.is_station_admin())
  );
