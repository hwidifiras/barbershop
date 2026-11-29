-- Barbershop mode: absences and closures on top of the weekly hours (docs/barbershop-mode/SPEC.md 4.20).
--
-- time_off: one row = the whole shop closed (employee_id null) or one barber away, from starts_at to ends_at
--   (full days or a few hours). The weekly hours (business_hours) are not touched: next week is normal.
-- employees.days_off: a barber's regular weekly day(s) off, 0 = Sunday ... 6 = Saturday (same as
--   business_hours.day_of_week).
-- get_booked_slots: also returns these ranges, so the booking page stops offering them.
-- check_slot_availability: "N'importe quel barbier" skips unavailable barbers; a new ONLINE booking for an
--   unavailable barber is refused ('barber_unavailable'). The barber can still book by hand (his choice).
-- Additive: one table, one column, one helper; the two functions are replaced with the same signatures.

create table if not exists public.time_off (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  employee_id uuid references public.employees(id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  note        text check (note is null or char_length(note) <= 200),
  created_at  timestamptz not null default now(),
  constraint time_off_range check (ends_at > starts_at)
);
create index if not exists time_off_business_range on public.time_off (business_id, starts_at, ends_at);
create index if not exists time_off_employee on public.time_off (employee_id) where employee_id is not null;

alter table public.time_off enable row level security;
drop policy if exists tenant_access_time_off on public.time_off;
create policy tenant_access_time_off on public.time_off
  for all using (business_id in (select public.my_business_ids()))
  with check (business_id in (select public.my_business_ids()));
grant select, insert, update, delete on public.time_off to authenticated;

alter table public.employees add column if not exists days_off smallint[] not null default '{}';
alter table public.employees drop constraint if exists employees_days_off_range;
alter table public.employees add constraint employees_days_off_range
  check (days_off <@ array[0,1,2,3,4,5,6]::smallint[]);

-- Is this barber (or the whole shop) away for any part of [p_start, p_end)?
create or replace function public.barber_unavailable(p_business_id uuid, p_employee_id uuid, p_start timestamptz, p_end timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.time_off t
    where t.business_id = p_business_id
      and (t.employee_id is null or t.employee_id = p_employee_id)
      and t.starts_at < p_end and p_start < t.ends_at
  ) or exists (
    select 1 from public.employees e
    join public.businesses b on b.id = e.business_id
    where e.id = p_employee_id
      and extract(dow from (p_start at time zone coalesce(b.timezone, 'UTC')))::smallint = any (e.days_off)
  );
$$;
revoke all on function public.barber_unavailable(uuid, uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.barber_unavailable(uuid, uuid, timestamptz, timestamptz) to authenticated, service_role;

create or replace function public.get_booked_slots(p_business_id uuid, p_date date, p_employee_id uuid default null)
returns table(starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with b as (
    select coalesce(timezone, 'UTC') as tz from public.businesses where id = p_business_id
  ), day as (
    -- The local day, its end kept one minute before midnight so callers counting minutes of the day
    -- never read the end as 00:00.
    select (p_date::timestamp at time zone b.tz) as d_from,
           ((p_date + 1)::timestamp at time zone b.tz) - interval '1 minute' as d_to
    from b
  )
  select a.starts_at, a.ends_at
  from public.appointments a, b
  where a.business_id = p_business_id
    and (a.starts_at at time zone b.tz)::date = p_date
    and a.status not in ('cancelled', 'no_show')
    and (p_employee_id is null or a.employee_id = p_employee_id)
  union all
  -- Absences / closures (SPEC 4.20), clipped to the day.
  select greatest(t.starts_at, day.d_from), least(t.ends_at, day.d_to)
  from public.time_off t, day
  where t.business_id = p_business_id
    and (t.employee_id is null or (p_employee_id is not null and t.employee_id = p_employee_id))
    and t.starts_at < day.d_to and day.d_from < t.ends_at
  union all
  -- The barber's regular day off: the whole day.
  select day.d_from, day.d_to
  from public.employees e, day
  where p_employee_id is not null and e.id = p_employee_id
    and extract(dow from p_date)::smallint = any (e.days_off)
$function$;

create or replace function public.check_slot_availability()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
DECLARE
  v_capacity           integer;
  v_count              integer;
  v_assigned_employee  uuid;
  v_any_employee       boolean;
BEGIN
  -- Manual unassign via dashboard must not be overridden by auto-assignment.
  IF TG_OP = 'UPDATE' THEN
    IF OLD.employee_id IS NOT NULL AND NEW.employee_id IS NULL THEN
      RETURN NEW;
    END IF;
  END IF;

  SELECT COALESCE(capacity, 1) INTO v_capacity
  FROM services
  WHERE id = NEW.service_id;

  IF NEW.employee_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(
      hashtextextended(NEW.business_id::text || ':' || NEW.service_id::text || ':alloc', 0)
    );

    SELECT EXISTS (
      SELECT 1 FROM employees e
      WHERE e.business_id = NEW.business_id
        AND e.is_active = true
    ) INTO v_any_employee;

    IF NOT v_any_employee THEN
      RAISE EXCEPTION 'no_staff_available';
    END IF;

    SELECT e.id INTO v_assigned_employee
    FROM employees e
    WHERE e.business_id = NEW.business_id
      AND e.is_active = true
      -- SPEC 4.20: never hand an "anyone" booking to an absent barber.
      AND NOT public.barber_unavailable(NEW.business_id, e.id, NEW.starts_at, COALESCE(NEW.ends_at, NEW.starts_at + interval '1 second'))
      AND (
        SELECT COUNT(*) FROM appointments a
        WHERE a.employee_id = e.id
          AND a.status    NOT IN ('cancelled', 'no_show')
          AND a.id        != NEW.id
          AND a.starts_at <  COALESCE(NEW.ends_at, NEW.starts_at + interval '1 second')
          AND NEW.starts_at < COALESCE(a.ends_at, a.starts_at + interval '1 second')
      ) < v_capacity
    ORDER BY e.id
    LIMIT 1;

    IF v_assigned_employee IS NULL THEN
      RAISE EXCEPTION 'slot_already_booked';
    END IF;

    NEW.employee_id := v_assigned_employee;
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(NEW.business_id::text || ':' || NEW.employee_id::text, 0)
  );

  -- SPEC 4.20: a client booking online cannot land on an absence; the barber's own bookings can.
  IF TG_OP = 'INSERT' AND NEW.source = 'online'
     AND public.barber_unavailable(NEW.business_id, NEW.employee_id, NEW.starts_at, COALESCE(NEW.ends_at, NEW.starts_at + interval '1 second')) THEN
    RAISE EXCEPTION 'barber_unavailable';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM appointments
  WHERE business_id = NEW.business_id
    AND employee_id = NEW.employee_id
    AND status      NOT IN ('cancelled', 'no_show')
    AND id          != NEW.id
    AND starts_at   <  COALESCE(NEW.ends_at, NEW.starts_at + interval '1 second')
    AND COALESCE(ends_at, starts_at + interval '1 second') > NEW.starts_at;

  IF v_count >= v_capacity THEN
    RAISE EXCEPTION 'slot_already_booked';
  END IF;

  RETURN NEW;
END;
$function$;
