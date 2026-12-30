-- ToothScout nurse portal v1. Additive, existing ts_profiles required.
-- NO bank details, health records, DBS images or identity documents in this release.
create table if not exists public.ts_nurse_preferences (
 nurse_id uuid primary key references public.ts_profiles(id) on delete cascade,
 contact_phone text, home_postcode text, gdc_number text,
 preferred_hourly_rate numeric(8,2) check(preferred_hourly_rate between 0 and 500),
 minimum_hourly_rate numeric(8,2) check(minimum_hourly_rate between 0 and 500),
 travel_radius_miles integer check(travel_radius_miles between 0 and 200),
 skills text, profile_complete boolean not null default false,
 updated_at timestamptz not null default now(),
 constraint rate_order check(minimum_hourly_rate is null or preferred_hourly_rate is null or minimum_hourly_rate<=preferred_hourly_rate)
);
create table if not exists public.ts_nurse_weekly_hours (
 nurse_id uuid not null references public.ts_profiles(id) on delete cascade,
 weekday integer not null check(weekday between 0 and 6),
 available boolean not null default false,
 start_time time, end_time time,
 primary key(nurse_id,weekday),
 check(not available or (start_time is not null and end_time is not null and end_time>start_time))
);
create table if not exists public.ts_nurse_date_overrides (
 nurse_id uuid not null references public.ts_profiles(id) on delete cascade,
 work_date date not null,
 available boolean not null default false,
 start_time time, end_time time,
 primary key(nurse_id,work_date),
 check(not available or (start_time is not null and end_time is not null and end_time>start_time))
);
create or replace function public.ts_is_nurse_owner(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_id=auth.uid() and exists(select 1 from public.ts_profiles where id=p_id and role='nurse');
$$;
revoke all on function public.ts_is_nurse_owner(uuid) from public,anon;
grant execute on function public.ts_is_nurse_owner(uuid) to authenticated;
do $$ declare t text; begin
 foreach t in array array['ts_nurse_preferences','ts_nurse_weekly_hours','ts_nurse_date_overrides'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='ts_nurse_scoped') then
 execute format('create policy ts_nurse_scoped on public.%I for all to authenticated using (public.ts_is_nurse_owner(nurse_id) or public.ts_compliance_is_admin()) with check (public.ts_is_nurse_owner(nurse_id) or public.ts_compliance_is_admin())',t);
 end if;
 end loop;
end $$;
-- This release does not automatically approve nurses or change marketplace permissions.
-- Guard against approving a nurse with missing profile or weekly availability.
-- Does NOT replace verification of clinical/compliance documents.
create or replace function public.ts_guard_nurse_onboarding() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role='nurse' and new.review='approved' and old.review is distinct from new.review then
  if not exists(select 1 from public.ts_nurse_preferences where nurse_id=new.id and profile_complete=true) then
   raise exception 'Nurse profile preferences incomplete';
  end if;
  if not exists(select 1 from public.ts_nurse_weekly_hours where nurse_id=new.id and available=true) then
   raise exception 'Nurse weekly availability missing';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists ts_guard_nurse_onboarding on public.ts_profiles;
create trigger ts_guard_nurse_onboarding before update of review on public.ts_profiles for each row execute function public.ts_guard_nurse_onboarding();
