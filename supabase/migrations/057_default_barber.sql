-- Barbershop mode: barber pre-selected on the public booking page (docs/barbershop-mode/SPEC.md 4.27).
--
-- businesses.booking_default_barber: NULL (default) = the shop's first barber (created at sign-up: the owner);
-- an employee id = that barber; 'any' = "Premier disponible". A barber who left falls back to NULL's rule.

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS booking_default_barber text;
