-- Barbershop mode: estimated delay shown to clients (docs/barbershop-mode/SPEC.md 4.16).
--
-- appointments.closed_at: when the visit was closed (paid with "Encaisser", "Terminé", "Absent" or
-- cancelled). Filled by the database itself, so the barber does nothing new: the estimate chains the
-- day's appointments from the real end of the last closed one. Reopening a visit clears it.
--
-- businesses.show_delay_estimate: the shop's switch (Settings), off by default.
--
-- Additive only: two nullable/defaulted columns and one trigger. No grants needed for new columns
-- (repo rule, migration 037).

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS closed_at timestamptz;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS show_delay_estimate boolean NOT NULL DEFAULT false;

create or replace function public.set_appointment_closed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('paid', 'completed', 'no_show', 'cancelled') then
    -- First closing wins: "Terminé" then "Encaisser" keeps the time the cut ended.
    if old.status not in ('paid', 'completed', 'no_show', 'cancelled') or new.closed_at is null then
      new.closed_at := coalesce(new.closed_at, now());
    end if;
  else
    new.closed_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_closed_at on public.appointments;
create trigger appointments_closed_at
  before update of status on public.appointments
  for each row
  when (old.status is distinct from new.status)
  execute function public.set_appointment_closed_at();
