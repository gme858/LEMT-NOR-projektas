-- Paleiskite vieną kartą TIK DEMO duomenų bazėje, po setup.sql. Be šios žymos pradinių duomenų skriptas neveikia.
create table public.demo_aplinka (sukurta timestamptz not null default now());
alter table public.demo_aplinka enable row level security;
revoke all on public.demo_aplinka from anon, authenticated;
