-- Shared machine running/stopped status. This is independent of coil usage and
-- does not read or modify public.coils.
create table if not exists public.machine_status (
  machine_number smallint primary key check (machine_number between 1 and 5),
  is_active boolean not null default true
);

-- Existing machines start as running. Never overwrite a status that already exists.
insert into public.machine_status (machine_number, is_active)
select n, true from generate_series(1, 5) as n
on conflict (machine_number) do nothing;

alter table public.machine_status enable row level security;
revoke all on public.machine_status from anon, public;
grant select on public.machine_status to authenticated;
grant update (is_active) on public.machine_status to authenticated;

drop policy if exists machine_status_read_authenticated on public.machine_status;
create policy machine_status_read_authenticated on public.machine_status
  for select to authenticated using (true);

drop policy if exists machine_status_master_update on public.machine_status;
create policy machine_status_master_update on public.machine_status
  for update to authenticated
  using (exists (
    select 1 from public.app_profiles p
    where p.user_id = auth.uid() and p.role = 'master'
  ))
  with check (exists (
    select 1 from public.app_profiles p
    where p.user_id = auth.uid() and p.role = 'master'
  ));

-- No INSERT/DELETE permissions: the five seeded rows are the shared options.
revoke insert, delete on public.machine_status from authenticated;
