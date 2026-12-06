-- The server (service role) must read and write time_off, recurring_bookings and recurring_skips: booking checks
-- a barber's time off (trigger barber_unavailable), the nightly job and the "Fidèles" screens use the others.
-- 048 and 051 granted these tables to `authenticated` only. Production works because its older default grants
-- cover them; a database built from these files (the test database, 2026-12-06) refused every online booking
-- with "permission denied for table time_off". Grant only, nothing removed: a no-op in production.
-- Numbered 060 so it lands after 059 (shop rhythm); it does not depend on it.

grant select, insert, update, delete on public.time_off           to service_role;
grant select, insert, update, delete on public.recurring_bookings to service_role;
grant select, insert, update, delete on public.recurring_skips    to service_role;
