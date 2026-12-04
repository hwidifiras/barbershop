-- Barbershop mode: online booking opening date (docs/barbershop-mode/SPEC.md 4.25).
--
-- businesses.booking_opens_on: when set and in the future, the public booking page shows
-- "Réservations en ligne à partir du …" and only offers days from that date; /api/book refuses
-- earlier dates. NULL (default) = no restriction. The owner's own bookings (Agenda) are not affected.

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS booking_opens_on date;
