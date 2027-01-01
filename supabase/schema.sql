-- Run this whole file in Supabase Dashboard > SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null,
 role text not null default 'staff' check (role in ('principal','staff')),
 created_at timestamptz not null default now()
);
create table if not exists public.system_settings (
 id integer primary key default 1 check (id=1),
 booking_open boolean not null default true,
 updated_at timestamptz not null default now()
);
insert into public.system_settings(id,booking_open) values(1,true) on conflict(id) do nothing;

create table if not exists public.bookings (
 id uuid primary key default gen_random_uuid(),
 reference_code text not null unique default upper(substr(encode(gen_random_bytes(6),'hex'),1,10)),
 meal_date date not null,
 meal_type text not null check (meal_type in ('Breakfast','Lunch','Dinner','Quraan Khwani')),
 donor_name text not null,
 phone text not null,
 address text not null,
 message text,
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 created_at timestamptz not null default now()
);

-- Safe public availability check: returns only true/false, never donor details.
create or replace function public.check_meal_availability(p_meal_date date, p_meal_type text)
returns boolean
language sql
stable
security definer
set search_path=public
as $$
  select exists(
    select 1 from public.system_settings
    where id=1 and booking_open=true
  )
  and not exists(
    select 1 from public.bookings
    where meal_date=p_meal_date
      and meal_type=p_meal_type
      and status in ('pending','approved')
  );
$$;
grant execute on function public.check_meal_availability(date,text) to anon, authenticated;

-- A slot is occupied by pending or approved requests; rejected/cancelled requests free it.
create unique index if not exists one_active_booking_per_meal_slot
on public.bookings(meal_date,meal_type) where status in ('pending','approved');

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role in ('staff','principal')) $$;
create or replace function public.is_principal()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='principal') $$;

alter table public.profiles enable row level security;
alter table public.bookings enable row level security;
alter table public.system_settings enable row level security;

create policy "staff can read profiles" on public.profiles for select to authenticated using (public.is_staff());
create policy "principal can manage profiles" on public.profiles for all to authenticated using (public.is_principal()) with check (public.is_principal());

create policy "public can read booking switch" on public.system_settings for select to anon,authenticated using (true);
create policy "principal manages booking switch" on public.system_settings for update to authenticated using (public.is_principal()) with check (public.is_principal());

create policy "public can submit pending booking when open" on public.bookings
for insert to anon,authenticated with check (
 status='pending'
 and exists(select 1 from public.system_settings where id=1 and booking_open=true)
);
create policy "staff can read all bookings" on public.bookings for select to authenticated using (public.is_staff());
create policy "staff can review bookings" on public.bookings for update to authenticated
using (public.is_staff()) with check (public.is_staff());

-- Create the first Principal in Supabase Authentication > Users, then run:
-- insert into public.profiles(id,full_name,role)
-- values ('AUTH_USER_UUID_HERE','Principal Name','principal');
-- Do not expose the service_role key in frontend code.