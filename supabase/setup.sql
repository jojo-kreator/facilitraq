-- FaciliTraq database. Run the whole file once in Supabase > SQL Editor. Safe to run again.
create table if not exists public.settings (id int primary key default 1 check (id = 1), org text not null default 'TCN');
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.centres (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique check (code ~ '^[A-Z0-9]{1,6}$')
);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  role text not null default 'manager' check (role in ('admin','manager')),
  centre_id uuid references public.centres
);

create table if not exists public.records (
  id text primary key,
  col text not null check (col in ('spaces','items','tasks','faults','vendors','audits')),
  centre_id uuid references public.centres,  -- empty only for vendors shared with every centre
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (centre_id is not null or col = 'vendors')
);
create index if not exists records_centre on public.records (centre_id);
create unique index if not exists records_tag on public.records ((data->>'tag')) where col = 'items';

create table if not exists public.tag_counters (prefix text primary key, n int not null);

-- Who is asking?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;

create or replace function public.my_centre() returns uuid
language sql stable security definer set search_path = '' as
$$ select centre_id from public.profiles where id = auth.uid() $$;

-- Every new login gets a profile with no centre, so it sees nothing until an administrator assigns one.
create or replace function public.new_profile() returns trigger
language plpgsql security definer set search_path = '' as
$$ begin insert into public.profiles (id, email) values (new.id, new.email) on conflict do nothing; return new; end $$;
drop trigger if exists on_new_user on auth.users;
create trigger on_new_user after insert on auth.users for each row execute function public.new_profile();
insert into public.profiles (id, email) select id, email from auth.users on conflict do nothing;

create or replace function public.stamp_record() returns trigger
language plpgsql set search_path = '' as
$$ begin
  if tg_op = 'UPDATE' and (new.id <> old.id or new.col <> old.col) then raise exception 'A record cannot change type'; end if;
  new.data := case when new.centre_id is null then new.data - 'centreId'
                   else jsonb_set(new.data, '{centreId}', to_jsonb(new.centre_id::text)) end;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists stamp on public.records;
create trigger stamp before insert or update on public.records for each row execute function public.stamp_record();

-- Hands out tag serial numbers so two people can never get the same one.
create or replace function public.next_tags(p_centre uuid, p_prefix text, p_qty int) returns int
language plpgsql security definer set search_path = '' as
$$ declare first_no int; centre_code text;
begin
  if not (public.is_admin() or coalesce(public.my_centre() = p_centre, false)) then raise exception 'Not your centre'; end if;
  select code into centre_code from public.centres where id = p_centre;
  if centre_code is null or split_part(p_prefix, '-', 2) <> centre_code or p_qty not between 1 and 100 then raise exception 'Bad tag request'; end if;
  insert into public.tag_counters as t (prefix, n) values (p_prefix, p_qty)
    on conflict (prefix) do update set n = t.n + p_qty
    returning n - p_qty + 1 into first_no;
  return first_no;
end $$;

-- Row level security: this is what keeps centres apart.
alter table public.settings enable row level security;
alter table public.centres enable row level security;
alter table public.profiles enable row level security;
alter table public.records enable row level security;
alter table public.tag_counters enable row level security;

revoke all on public.settings, public.centres, public.profiles, public.records, public.tag_counters from anon, authenticated;
grant select, update on public.settings, public.profiles to authenticated;
grant select, insert, update on public.centres to authenticated;
grant select, insert, update, delete on public.records to authenticated;
revoke execute on function public.next_tags(uuid, text, int) from public, anon;
grant execute on function public.next_tags(uuid, text, int), public.is_admin(), public.my_centre() to authenticated;

drop policy if exists read on public.settings;
create policy read on public.settings for select to authenticated using (public.is_admin() or public.my_centre() is not null);
drop policy if exists change on public.settings;
create policy change on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists read on public.centres;
create policy read on public.centres for select to authenticated using (public.is_admin() or id = public.my_centre());
drop policy if exists add on public.centres;
create policy add on public.centres for insert to authenticated with check (public.is_admin());
drop policy if exists change on public.centres;
create policy change on public.centres for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists read on public.profiles;
create policy read on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists change on public.profiles;
create policy change on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists read on public.records;
create policy read on public.records for select to authenticated using (
  public.is_admin() or centre_id = public.my_centre()
  or (col = 'vendors' and centre_id is null and public.my_centre() is not null));
drop policy if exists add on public.records;
create policy add on public.records for insert to authenticated with check (public.is_admin() or centre_id = public.my_centre());
drop policy if exists change on public.records;
create policy change on public.records for update to authenticated
  using (public.is_admin() or centre_id = public.my_centre())
  with check (public.is_admin() or centre_id = public.my_centre());
drop policy if exists remove on public.records;
create policy remove on public.records for delete to authenticated using (
  public.is_admin() or (centre_id = public.my_centre() and col in ('tasks','faults','vendors')));
