alter table public.coils
  add column if not exists waiting_machine_4_or_5 boolean not null default false;

update public.coils
set waiting_machine_4_or_5 = true
where id = '8125f1f7-152c-466d-8e23-77f13df5302b'
  and gauge = '5,0' and is_finalized = false and machine_number is null;

update public.coils
set machine_number = null, waiting_machine_4_or_5 = true
where id = 'dacfb7b7-cd29-4d9d-8909-30b2a40b3cb1'
  and gauge = '6,0' and is_finalized = false and machine_number = 4;
