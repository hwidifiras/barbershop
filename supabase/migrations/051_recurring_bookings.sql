-- Barbershop mode: "Clients fidèles" — a visit that repeats by itself (docs/barbershop-mode/SPEC.md 4.22).
--
-- recurring_bookings: one row per loyal client rhythm (client, barber, services frozen as lines, local start
--   time, first date, every N days, how many weeks to book ahead, optional end, pause).
-- appointments.recurring_id / occurrence_date: each visit it created, and which date of the rhythm it is.
--   Unique per (recurring_id, occurrence_date): a date is never created twice, and a visit moved "only this
--   time" (Reporter) or cancelled is not re-created.
-- recurring_skips: dates that could not be booked (shop closed / barber away / time taken) — shown to the
--   barber as "À replacer"; never double-booked.
-- generate_recurring_bookings(p_recurring_id): books what is missing up to the horizon. Called after a
--   change from the app (the owner's own rhythm only) and every night by pg_cron for all shops.

create table if not exists public.recurring_bookings (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id) on delete cascade,
  client_id     uuid not null references public.clients(id) on delete cascade,
  employee_id   uuid not null references public.employees(id) on delete cascade,
  service_id    uuid not null references public.services(id) on delete cascade,
  lines         jsonb not null default '[]'::jsonb,
  items_summary text,
  price         numeric(10,2) not null check (price >= 0),
  duration_min  integer not null check (duration_min between 5 and 480),
  start_time    time not null,
  anchor_date   date not null,
  interval_days integer not null check (interval_days between 1 and 120),
  horizon_weeks smallint not null default 4 check (horizon_weeks between 1 and 12),
  ends_on       date,
  paused        boolean not null default false,
  active        boolean not null default true,
  note          text check (note is null or char_length(note) <= 200),
  created_at    timestamptz not null default now(),
  constraint recurring_bookings_end_after_start check (ends_on is null or ends_on >= anchor_date)
);
create index if not exists recurring_bookings_business on public.recurring_bookings (business_id) where active;
create index if not exists recurring_bookings_client on public.recurring_bookings (client_id);

alter table public.recurring_bookings enable row level security;
drop policy if exists tenant_access_recurring_bookings on public.recurring_bookings;
create policy tenant_access_recurring_bookings on public.recurring_bookings
  for all using (business_id in (select public.my_business_ids()))
  with check (business_id in (select public.my_business_ids()));
grant select, insert, update, delete on public.recurring_bookings to authenticated;

create table if not exists public.recurring_skips (
  recurring_id    uuid not null references public.recurring_bookings(id) on delete cascade,
  occurrence_date date not null,
  business_id     uuid not null references public.businesses(id) on delete cascade,
  reason          text not null check (reason in ('closed', 'unavailable', 'taken')),
  resolved        boolean not null default false,
  created_at      timestamptz not null default now(),
  primary key (recurring_id, occurrence_date)
);
create index if not exists recurring_skips_open on public.recurring_skips (business_id) where not resolved;
alter table public.recurring_skips enable row level security;
drop policy if exists tenant_access_recurring_skips on public.recurring_skips;
create policy tenant_access_recurring_skips on public.recurring_skips
  for all using (business_id in (select public.my_business_ids()))
  with check (business_id in (select public.my_business_ids()));
grant select, insert, update, delete on public.recurring_skips to authenticated;

alter table public.appointments add column if not exists recurring_id uuid references public.recurring_bookings(id) on delete set null;
alter table public.appointments add column if not exists occurrence_date date;
create unique index if not exists appointments_recurring_occurrence on public.appointments (recurring_id, occurrence_date) where recurring_id is not null;

create or replace function public.generate_recurring_bookings(p_recurring_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  s        public.recurring_bookings%rowtype;
  v_tz     text;
  v_today  date;
  v_last   date;
  v_d      date;
  v_start  timestamptz;
  v_end    timestamptz;
  v_hours  public.business_hours%rowtype;
  v_appt   uuid;
  v_made   integer := 0;
begin
  -- From the app: only one rhythm, and only of the caller's own shop. From pg_cron (no user): all.
  if auth.uid() is not null then
    if p_recurring_id is null or not exists (
      select 1 from public.recurring_bookings r where r.id = p_recurring_id and r.business_id in (select public.my_business_ids())
    ) then
      raise exception 'not_allowed';
    end if;
  end if;

  for s in
    select * from public.recurring_bookings r
    where r.active and not r.paused and (p_recurring_id is null or r.id = p_recurring_id)
      -- The client, barber and service must belong to the same shop as the rhythm.
      and exists (select 1 from public.clients c where c.id = r.client_id and c.business_id = r.business_id)
      and exists (select 1 from public.employees e where e.id = r.employee_id and e.business_id = r.business_id and e.is_active)
      and exists (select 1 from public.services v where v.id = r.service_id and v.business_id = r.business_id)
  loop
    select coalesce(timezone, 'UTC') into v_tz from public.businesses where id = s.business_id;
    v_today := (now() at time zone v_tz)::date;
    v_last := v_today + s.horizon_weeks * 7;
    if s.ends_on is not null and s.ends_on < v_last then v_last := s.ends_on; end if;

    v_d := s.anchor_date;
    if v_d < v_today then
      v_d := s.anchor_date + (ceil((v_today - s.anchor_date)::numeric / s.interval_days))::integer * s.interval_days;
    end if;

    while v_d <= v_last loop
      if not exists (select 1 from public.appointments a where a.recurring_id = s.id and a.occurrence_date = v_d)
         and not exists (select 1 from public.recurring_skips k where k.recurring_id = s.id and k.occurrence_date = v_d) then
        v_start := (v_d + s.start_time) at time zone v_tz;
        v_end := v_start + make_interval(mins => s.duration_min);
        if v_start > now() then
          select * into v_hours from public.business_hours h
            where h.business_id = s.business_id and h.day_of_week = extract(dow from v_d)::integer;
          if found and (not v_hours.is_open
                        or s.start_time < v_hours.open_time::time
                        or s.start_time + make_interval(mins => s.duration_min) > v_hours.close_time::time) then
            insert into public.recurring_skips (recurring_id, occurrence_date, business_id, reason) values (s.id, v_d, s.business_id, 'closed');
          elsif public.barber_unavailable(s.business_id, s.employee_id, v_start, v_end) then
            insert into public.recurring_skips (recurring_id, occurrence_date, business_id, reason) values (s.id, v_d, s.business_id, 'unavailable');
          else
            begin
              insert into public.appointments (business_id, client_id, employee_id, service_id, starts_at, ends_at,
                                               status, source, price, items_summary, recurring_id, occurrence_date)
              values (s.business_id, s.client_id, s.employee_id, s.service_id, v_start, v_end,
                      'confirmed', 'manual', s.price, s.items_summary, s.id, v_d)
              returning id into v_appt;
              if jsonb_array_length(s.lines) > 1 then
                insert into public.appointment_items (appointment_id, business_id, service_id, name, price, duration_min, position)
                select v_appt, s.business_id, (l.value->>'service_id')::uuid, l.value->>'name', (l.value->>'price')::numeric,
                       (l.value->>'duration_min')::integer, (l.ordinality - 1)::integer
                from jsonb_array_elements(s.lines) with ordinality as l(value, ordinality);
              end if;
              v_made := v_made + 1;
            exception when others then
              if sqlerrm like '%slot_already_booked%' then
                insert into public.recurring_skips (recurring_id, occurrence_date, business_id, reason) values (s.id, v_d, s.business_id, 'taken');
              else
                raise;
              end if;
            end;
          end if;
        end if;
      end if;
      v_d := v_d + s.interval_days;
    end loop;
  end loop;
  return v_made;
end;
$$;
revoke all on function public.generate_recurring_bookings(uuid) from public, anon;
grant execute on function public.generate_recurring_bookings(uuid) to authenticated, service_role;

select cron.unschedule('recurring-bookings') where exists (select 1 from cron.job where jobname = 'recurring-bookings');
select cron.schedule('recurring-bookings', '17 1 * * *', $job$ select public.generate_recurring_bookings(null); $job$);
