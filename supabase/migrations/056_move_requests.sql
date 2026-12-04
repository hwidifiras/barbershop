-- Barbershop mode: one visit a week, moves asked online and approved by the shop (docs/barbershop-mode/SPEC.md 4.26).
--
-- A client who already has a coming visit and picks a new time within 7 days of it does not get a second
-- booking: he asks to MOVE it. The new time is booked right away as a held visit (status 'pending',
-- move_of = the visit it replaces, move_state 'requested') so nobody else takes it; the old visit stays.
-- The owner (or the barber, with the "manage bookings" right, for his own clients) accepts or refuses.
-- Without an answer the shop's automatic choice applies after move_auto_minutes (default: accept, 2 h).
--
-- appointments.move_of     : the visit this one replaces (only on a held move).
-- appointments.move_state  : requested | accepted | refused | auto_accepted | auto_refused | expired.
-- appointments.move_due_at : when the automatic choice applies.
-- businesses.move_auto_action / move_auto_minutes : the shop's setting.
-- decide_move(): the only way to settle a request, all or nothing. Called by the server (service role)
--   after it checked who decides; not callable from the browser.

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS move_of uuid REFERENCES public.appointments(id) ON DELETE SET NULL;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS move_state text;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS move_due_at timestamptz;
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_move_state_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_move_state_check
  CHECK (move_state IS NULL OR move_state IN ('requested', 'accepted', 'refused', 'auto_accepted', 'auto_refused', 'expired'));
CREATE INDEX IF NOT EXISTS appointments_move_requested_idx
  ON public.appointments (business_id, move_due_at) WHERE move_state = 'requested';
CREATE INDEX IF NOT EXISTS appointments_move_of_idx ON public.appointments (move_of) WHERE move_of IS NOT NULL;

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS move_auto_action text NOT NULL DEFAULT 'accept';
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS move_auto_minutes integer NOT NULL DEFAULT 120;
ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_move_auto_action_check;
ALTER TABLE public.businesses ADD CONSTRAINT businesses_move_auto_action_check CHECK (move_auto_action IN ('accept', 'refuse'));
ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_move_auto_minutes_check;
ALTER TABLE public.businesses ADD CONSTRAINT businesses_move_auto_minutes_check CHECK (move_auto_minutes BETWEEN 15 AND 1440);

-- Settle one request. p_accept: true = the new time replaces the old visit; false = the held time is freed.
-- p_state: the move_state to record (accepted/refused, auto_accepted/auto_refused, expired).
-- Returns 'ok', 'not_found' or 'already' (settled before, e.g. by the barber and the timer at once).
create or replace function public.decide_move(p_new_id uuid, p_accept boolean, p_state text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  n public.appointments%rowtype;
begin
  if p_state not in ('accepted', 'refused', 'auto_accepted', 'auto_refused', 'expired') then
    raise exception 'bad_state';
  end if;
  select * into n from public.appointments where id = p_new_id for update;
  if not found or n.move_of is null then
    return 'not_found';
  end if;
  if n.move_state <> 'requested' or n.status <> 'pending' then
    return 'already';
  end if;

  if p_accept then
    -- The old visit is cancelled only if it is still to come (not done meanwhile).
    update public.appointments set status = 'cancelled'
      where id = n.move_of and status in ('pending', 'confirmed');
    update public.appointments set status = 'confirmed', move_state = p_state where id = n.id;
  else
    update public.appointments set status = 'cancelled', move_state = p_state where id = n.id;
  end if;
  return 'ok';
end;
$$;

revoke all on function public.decide_move(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.decide_move(uuid, boolean, text) to service_role;
