-- "Avec temps de pose" (docs/barbershop-mode/SPEC.md 4.41, SCOPE.md §6 step S3). Additive and idempotent.
--
-- services.pose_after_min / pose_min: a service in three parts, work / waiting / work (protein 15 / 45 / 30).
--   Both empty = no pose (every service before S3). The last part is duration_min minus the two.
-- appointments.pose_from / pose_until: the waiting window of a booked visit (set by the code that books it).
--   Both empty = the visit is one block, exactly as before.
-- appt_work_overlap(): do two visits' WORK parts overlap? A barber is free during a pose.
-- check_slot_availability(): the double-booking lock counts only work parts; the pose window follows a moved
--   visit, is dropped when the service changes or the window no longer fits; a pose visit never "overflows".
-- get_booked_slots_grid() / get_booked_slots(3 args): busy ranges split around a pose.
--
-- While no service has a pose, every function answers exactly as before (all new columns are empty).

-- 1. Columns ------------------------------------------------------------------------------------------------
alter table public.services add column if not exists pose_after_min integer;
alter table public.services add column if not exists pose_min integer;
alter table public.services drop constraint if exists services_pose_valid;
alter table public.services add constraint services_pose_valid check (
  (pose_after_min is null and pose_min is null)
  or (pose_after_min >= 5 and pose_min >= 5 and pose_after_min % 5 = 0 and pose_min % 5 = 0
      and duration_min - pose_after_min - pose_min >= 5)
);
comment on column public.services.pose_after_min is 'Work before the pose, minutes (SPEC 4.41); NULL = no pose';
comment on column public.services.pose_min is 'Pose (waiting, barber free), minutes (SPEC 4.41); NULL = no pose';

alter table public.appointments add column if not exists pose_from timestamptz;
alter table public.appointments add column if not exists pose_until timestamptz;
alter table public.appointments drop constraint if exists appointments_pose_window;
alter table public.appointments add constraint appointments_pose_window check (
  (pose_from is null and pose_until is null)
  or (ends_at is not null and pose_from > starts_at and pose_until > pose_from and pose_until < ends_at)
);
comment on column public.appointments.pose_from is 'Start of the pose (barber free) inside this visit (SPEC 4.41); NULL = one block';
comment on column public.appointments.pose_until is 'End of the pose (SPEC 4.41)';

-- 2. Work-part overlap ---------------------------------------------------------------------------------------
-- Parts of a visit: [start, pose_from) and [pose_until, end) with a pose, else [start, end).
create or replace function public.appt_work_overlap(
  s1 timestamptz, e1 timestamptz, pf1 timestamptz, pu1 timestamptz,
  s2 timestamptz, e2 timestamptz, pf2 timestamptz, pu2 timestamptz)
returns boolean
language sql
immutable
set search_path to 'public'
as $function$
  select exists (
    select 1
    from (values (s1, coalesce(pf1, e1)), (case when pf1 is not null then pu1 end, e1)) a(fs, fe),
         (values (s2, coalesce(pf2, e2)), (case when pf2 is not null then pu2 end, e2)) b(fs, fe)
    where a.fs is not null and b.fs is not null
      and a.fs < b.fe and b.fs < a.fe
  )
$function$;
grant execute on function public.appt_work_overlap(timestamptz, timestamptz, timestamptz, timestamptz, timestamptz, timestamptz, timestamptz, timestamptz)
  to authenticated, service_role;

-- 3. The double-booking lock (same as 050, plus the pose) ---------------------------------------------------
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
    -- SPEC 4.41: the pose follows the visit unless the update sets it itself.
    IF NEW.pose_from IS NOT DISTINCT FROM OLD.pose_from AND NEW.pose_until IS NOT DISTINCT FROM OLD.pose_until
       AND OLD.pose_from IS NOT NULL THEN
      IF NEW.service_id IS DISTINCT FROM OLD.service_id THEN
        NEW.pose_from := NULL;
        NEW.pose_until := NULL;
      ELSIF NEW.starts_at IS DISTINCT FROM OLD.starts_at THEN
        NEW.pose_from := OLD.pose_from + (NEW.starts_at - OLD.starts_at);
        NEW.pose_until := OLD.pose_until + (NEW.starts_at - OLD.starts_at);
      END IF;
    END IF;
  END IF;

  -- SPEC 4.41: a pose that does not fit inside the visit is dropped (the visit is then one block: the safe side).
  IF NEW.pose_from IS NULL OR NEW.pose_until IS NULL OR NEW.ends_at IS NULL
     OR NEW.pose_from <= NEW.starts_at OR NEW.pose_until <= NEW.pose_from OR NEW.pose_until >= NEW.ends_at THEN
    NEW.pose_from := NULL;
    NEW.pose_until := NULL;
  ELSE
    NEW.blocks_until := NULL; -- a visit with a pose holds its real time, it never "overflows"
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
          AND public.appt_work_overlap(NEW.starts_at, v_new_end, NEW.pose_from, NEW.pose_until,
                a.starts_at, COALESCE(a.blocks_until, a.ends_at, a.starts_at + interval '1 second'), a.pose_from, a.pose_until)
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
  FROM appointments a
  WHERE a.business_id = NEW.business_id
    AND a.employee_id = NEW.employee_id
    AND a.status      NOT IN ('cancelled', 'no_show')
    AND a.id          != NEW.id
    AND a.starts_at   <  v_new_end
    AND COALESCE(a.blocks_until, a.ends_at, a.starts_at + interval '1 second') > NEW.starts_at
    AND public.appt_work_overlap(NEW.starts_at, v_new_end, NEW.pose_from, NEW.pose_until,
          a.starts_at, COALESCE(a.blocks_until, a.ends_at, a.starts_at + interval '1 second'), a.pose_from, a.pose_until);

  IF v_count >= v_capacity THEN
    RAISE EXCEPTION 'slot_already_booked';
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Busy ranges for the booking page, split around a pose ---------------------------------------------------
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
  select p.fs, p.fe, p.ov
  from public.appointments a, b,
       lateral (values
         (a.starts_at, coalesce(a.pose_from, a.blocks_until, a.ends_at), a.pose_from is null and a.blocks_until is not null),
         (case when a.pose_from is not null then a.pose_until end, a.ends_at, false)
       ) p(fs, fe, ov)
  where a.business_id = p_business_id
    and (a.starts_at at time zone b.tz)::date = p_date
    and a.status not in ('cancelled', 'no_show')
    and a.employee_id = p_employee_id
    and p.fs is not null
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
    select (p_date::timestamp at time zone b.tz) as d_from,
           ((p_date + 1)::timestamp at time zone b.tz) - interval '1 minute' as d_to
    from b
  )
  select p.fs, p.fe
  from public.appointments a, b,
       lateral (values
         (a.starts_at, coalesce(a.pose_from, a.ends_at)),
         (case when a.pose_from is not null then a.pose_until end, a.ends_at)
       ) p(fs, fe)
  where a.business_id = p_business_id
    and (a.starts_at at time zone b.tz)::date = p_date
    and a.status not in ('cancelled', 'no_show')
    and (p_employee_id is null or a.employee_id = p_employee_id)
    and p.fs is not null
  union all
  select greatest(t.starts_at, day.d_from), least(t.ends_at, day.d_to)
  from public.time_off t, day
  where t.business_id = p_business_id
    and (t.employee_id is null or (p_employee_id is not null and t.employee_id = p_employee_id))
    and t.starts_at < day.d_to and day.d_from < t.ends_at
  union all
  select day.d_from, day.d_to
  from public.employees e, day
  where p_employee_id is not null and e.id = p_employee_id
    and extract(dow from p_date)::smallint = any (e.days_off)
$function$;
-- anon: busy time ranges for the public booking page (no client data)
grant execute on function public.get_booked_slots(uuid, date, uuid) to anon, authenticated, service_role;
