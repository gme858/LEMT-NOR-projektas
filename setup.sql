-- EMT projekto biudžetas: duomenų bazės paruošimas.
-- Supabase > SQL Editor > New query: įklijuokite visą failą ir spauskite Run (vieną kartą).

create table public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null default 'pending' check (role in ('pending','viewer','editor','admin')),
  created_at timestamptz not null default now()
);

create table public.records (
  coll text not null check (coll in ('plan','items','years')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 100000),
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by text not null default '',
  primary key (coll, id)
);

create table public.history (
  id bigint generated always as identity primary key,
  coll text not null,
  doc_id text not null,
  action text not null,
  old jsonb,
  new jsonb,
  at timestamptz not null default now(),
  by_name text not null default ''
);
create index history_at on public.history (at desc);

-- Prisijungusio žmogaus teisė ir vardas
create function public.my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.members where user_id = auth.uid() $$;
create function public.my_name() returns text language sql stable security definer set search_path = '' as
$$ select coalesce(nullif(name, ''), email) from public.members where user_id = auth.uid() $$;

-- Naujas naudotojas laukia patvirtinimo. Pats pirmasis tampa administratoriumi.
create function public.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(858);
  insert into public.members (user_id, email, name, role)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data->>'name', ''), 100),
          case when exists (select 1 from public.members) then 'pending' else 'admin' end);
  return new;
end $$;
create trigger emt_on_signup after insert on auth.users for each row execute function public.on_signup();

-- Bent vienas administratorius turi likti
create function public.keep_admin() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(858);
  if old.role = 'admin' and new.role <> 'admin'
     and not exists (select 1 from public.members where role = 'admin' and user_id <> old.user_id) then
    raise exception 'last_admin';
  end if;
  return new;
end $$;
create trigger emt_keep_admin before update on public.members for each row execute function public.keep_admin();

-- Versiją, laiką ir autorių įrašo pati duomenų bazė
create function public.stamp_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.coll := old.coll; new.id := old.id; new.version := old.version + 1;
  else
    new.version := 1;
  end if;
  new.updated_at := now();
  new.updated_by := coalesce(public.my_name(), '');
  return new;
end $$;
create trigger emt_stamp before insert or update on public.records for each row execute function public.stamp_record();

create function public.log_record() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.data = new.data then return null; end if;
  insert into public.history (coll, doc_id, action, old, new, by_name)
  values (case when tg_op = 'DELETE' then old.coll else new.coll end,
          case when tg_op = 'DELETE' then old.id else new.id end, lower(tg_op),
          case when tg_op <> 'INSERT' then old.data end,
          case when tg_op <> 'DELETE' then new.data end, coalesce(public.my_name(), ''));
  return null;
end $$;
create trigger emt_log after insert or update or delete on public.records for each row execute function public.log_record();

-- Prieigos taisyklės: neprisijungę ir nepatvirtinti nemato nieko
alter table public.members enable row level security;
alter table public.records enable row level security;
alter table public.history enable row level security;

create policy "mato save arba administratorius" on public.members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.my_role()) = 'admin');
create policy "teises keicia administratorius" on public.members for update to authenticated
  using ((select public.my_role()) = 'admin') with check ((select public.my_role()) = 'admin');

create policy "mato komanda" on public.records for select to authenticated
  using ((select public.my_role()) in ('viewer','editor','admin'));
create policy "prideda redaktoriai" on public.records for insert to authenticated
  with check ((select public.my_role()) in ('editor','admin'));
create policy "keicia redaktoriai" on public.records for update to authenticated
  using ((select public.my_role()) in ('editor','admin')) with check ((select public.my_role()) in ('editor','admin'));
create policy "trina redaktoriai" on public.records for delete to authenticated
  using ((select public.my_role()) in ('editor','admin'));

create policy "istorija mato komanda" on public.history for select to authenticated
  using ((select public.my_role()) in ('viewer','editor','admin'));

revoke all on public.members, public.records, public.history from anon, authenticated;
grant select on public.members, public.history to authenticated;
grant update (role) on public.members to authenticated;
grant select, insert, update, delete on public.records to authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.my_role(), public.my_name() to authenticated;

-- Pakeitimai iškart pasiekia kitus prisijungusius
alter publication supabase_realtime add table public.records;

-- ============ Paskyros ir rolės (antras etapas) ============
-- Paskyras kuria tik administratorius: vartotojo vardas, rolė ir laikinas slaptažodis
drop trigger emt_on_signup on auth.users;
drop function public.on_signup();
alter table public.members rename column email to username;
alter table public.members add constraint members_username_key unique (username);
alter table public.members add column must_change boolean not null default true;

create or replace function public.my_name() returns text language sql stable security definer set search_path = '' as
$$ select coalesce(nullif(name, ''), username) from public.members where user_id = auth.uid() $$;

-- Leidimai sukurti paskyrą. Juos įrašo tik serverio funkcija „team“.
create table public.invites (
  username text primary key check (username ~ '^[a-z0-9][a-z0-9._-]{2,39}$'),
  name text not null default '',
  role text not null check (role in ('viewer','editor','admin')),
  must_change boolean not null default true
);
-- Vienkartinis pirmojo administratoriaus kodas (saugoma tik jo maiša)
create table public.setup_codes (hash text primary key);

-- Be leidimo paskyra nesukuriama, todėl savarankiška registracija neįmanoma
create function public.on_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  delete from public.invites where username || '@emt.invalid' = lower(new.email) returning * into i;
  if i.username is null then raise exception 'not_invited'; end if;
  insert into public.members (user_id, username, name, role, must_change) values (new.id, i.username, i.name, i.role, i.must_change);
  return new;
end $$;
create trigger emt_on_new_user after insert on auth.users for each row execute function public.on_new_user();

-- Žmogus pasikeitė laikiną slaptažodį
create function public.password_changed() returns void language sql security definer set search_path = '' as
$$ update public.members set must_change = false where user_id = auth.uid() $$;

alter table public.invites enable row level security;
alter table public.setup_codes enable row level security;
revoke all on public.invites, public.setup_codes from anon, authenticated;
grant all on public.invites, public.setup_codes, public.members to service_role;
revoke execute on function public.on_new_user(), public.password_changed() from public, anon, authenticated;
grant execute on function public.password_changed() to authenticated;

-- ============ Prisegti failai (trečias etapas) ============
-- Privati saugykla tiekėjų pasiūlymams. Atidaro visi patvirtinti nariai, prisega redaktoriai.
-- Keisti ir trinti failų iš programos negalima: nuo prekės failas tik atsegamas, todėl jį galima atkurti iš istorijos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('pasiulymai', 'pasiulymai', false, 20971520, array[
  'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.text', 'application/vnd.oasis.opendocument.spreadsheet',
  'image/jpeg', 'image/png', 'application/vnd.ms-outlook', 'message/rfc822',
  'application/vnd.lt.archyvai.adoc-2008', 'application/vnd.etsi.asic-e+zip']);

create policy "pasiulymus mato komanda" on storage.objects for select to authenticated
  using (bucket_id = 'pasiulymai' and (select public.my_role()) in ('viewer','editor','admin'));
create policy "pasiulymus prisega redaktoriai" on storage.objects for insert to authenticated
  with check (bucket_id = 'pasiulymai' and (select public.my_role()) in ('editor','admin'));
