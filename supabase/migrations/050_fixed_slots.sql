-- Barbershop mode: fixed hourly slots for online bookings (docs/barbershop-mode/SPEC.md 4.21).
--
-- businesses.fixed_slots: the shop's switch (Settings), off by default.
-- appointments.blocks_until: for an online visit that overflows its hourly slot (coupe complet + soin =
--   75 min), the end of its own slot. Conflicts use coalesce(blocks_until, ends_at), so the next hour stays
--   bookable and the next client just waits (the delay estimate shows it). ends_at stays the real end.
--   Cleared when the barber moves the visit (Reporter): his own placements use real times.
-- get_booked_slots_grid: like get_booked_slots, with the conflict end and an "overflows" flag, for the
--   booking page's grid (no two overflows in a row).
-- check_slot_availability: same as 048, with coalesce(blocks_until, ends_at) on both sides.

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS fixed_slots boolean NOT NULL DEFAULT false;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS blocks_until timestamptz;
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_blocks_until_range;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_blocks_until_range
  CHECK (blocks_until IS NULL OR (blocks_until > starts_at AND blocks_until <= ends_at));

create or replace function public.get_booked_slots_grid(p_business_id uuid, p_date date, p_employee_id uuid)
returns table(starts_at timestamptz, ends_at timestamptz, overflows boolean)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with b as (
    select coalesce(timezone, 'UTC') as tz from public.businesses where id = p_business_id
  ), day as (
    select (p_date::timestamp at time zone b.tz) as d_from,
           ((p_date + 1)::timestamp at time zone b.tz) - interval '1 minute' as d_to
    from b
  )
  select a.starts_at, coalesce(a.blocks_until, a.ends_at), a.blocks_until is not null
  from public.appointments a, b
  where a.business_id = p_business_id
    and (a.starts_at at time zone b.tz)::date = p_date
    and a.status not in ('cancelled', 'no_show')
    and a.employee_id = p_employee_id
  union all
  select greatest(t.starts_at, day.d_from), least(t.ends_at, day.d_to), false
  from public.time_off t, day
  where t.business_id = p_business_id
    and (t.employee_id is null or t.employee_id = p_employee_id)
    and t.starts_at < day.d_to and day.d_from < t.ends_at
  union all
  select day.d_from, day.d_to, false
  from public.employees e, day
  where e.id = p_employee_id
    and extract(dow from p_date)::smallint = any (e.days_off)
$function$;
-- anon: busy time ranges of one barber for the public booking page (no client data)
grant execute on function public.get_booked_slots_grid(uuid, date, uuid) to anon, authenticated, service_role;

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
  v_new_end            timestamptz;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.employee_id IS NOT NULL AND NEW.employee_id IS NULL THEN
      RETURN NEW;
    END IF;
    -- SPEC 4.21: a visit moved by the barber (Reporter) holds its real time again.
    IF NEW.starts_at IS DISTINCT FROM OLD.starts_at OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
       OR NEW.employee_id IS DISTINCT FROM OLD.employee_id THEN
      NEW.blocks_until := NULL;
    END IF;
  END IF;

  v_new_end := COALESCE(NEW.blocks_until, NEW.ends_at, NEW.starts_at + interval '1 second');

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
      AND NOT public.barber_unavailable(NEW.business_id, e.id, NEW.starts_at, v_new_end)
      AND (
        SELECT COUNT(*) FROM appointments a
        WHERE a.employee_id = e.id
          AND a.status    NOT IN ('cancelled', 'no_show')
          AND a.id        != NEW.id
          AND a.starts_at <  v_new_end
          AND NEW.starts_at < COALESCE(a.blocks_until, a.ends_at, a.starts_at + interval '1 second')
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

  IF TG_OP = 'INSERT' AND NEW.source = 'online'
     AND public.barber_unavailable(NEW.business_id, NEW.employee_id, NEW.starts_at, v_new_end) THEN
    RAISE EXCEPTION 'barber_unavailable';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM appointments
  WHERE business_id = NEW.business_id
    AND employee_id = NEW.employee_id
    AND status      NOT IN ('cancelled', 'no_show')
    AND id          != NEW.id
    AND starts_at   <  v_new_end
    AND COALESCE(blocks_until, ends_at, starts_at + interval '1 second') > NEW.starts_at;

  IF v_count >= v_capacity THEN
    RAISE EXCEPTION 'slot_already_booked';
  END IF;

  RETURN NEW;
END;
$function$;
