-- Security advisor follow-up to 048 (SPEC 4.20): barber_unavailable() runs with the caller's rights, so a
-- signed-in user only sees their own shop's absences. The booking trigger still works: barbers insert into
-- their own shop (RLS allows it) and online bookings run as service_role.
alter function public.barber_unavailable(uuid, uuid, timestamptz, timestamptz) security invoker;
