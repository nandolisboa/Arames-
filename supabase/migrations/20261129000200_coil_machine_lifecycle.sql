-- Bobina: máquina, instalação, encerramento e edição administrativa.
-- A migração é aditiva: registros existentes mantêm seus dados; datas e máquina
-- ficam nulas até um administrador confirmar os valores reais.

alter table public.coils
  add column if not exists machine_number smallint,
  add column if not exists installed_on date,
  add column if not exists finished_on date,
  add column if not exists is_finalized boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.coils'::regclass
      and conname = 'coils_machine_number_range_check'
  ) then
    alter table public.coils
      add constraint coils_machine_number_range_check
      check (machine_number is null or machine_number between 1 and 5);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.coils'::regclass
      and conname = 'coils_lifecycle_dates_check'
  ) then
    alter table public.coils
      add constraint coils_lifecycle_dates_check
      check (
        (installed_on is null or finished_on is null or finished_on >= installed_on)
        and (not is_finalized or finished_on is not null)
      );
  end if;
end $$;

-- A atualização fica disponível somente para master; leitura e cadastro continuam
-- sujeitos às políticas já existentes.
drop policy if exists "only master can update coils" on public.coils;
create policy "only master can update coils"
  on public.coils for update to authenticated
  using (
    exists (
      select 1 from public.app_profiles p
      where p.user_id = auth.uid() and p.role = 'master'
    )
  )
  with check (
    exists (
      select 1 from public.app_profiles p
      where p.user_id = auth.uid() and p.role = 'master'
    )
  );

grant update on public.coils to authenticated;
