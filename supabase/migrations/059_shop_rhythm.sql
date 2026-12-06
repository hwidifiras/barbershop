-- Barbershop mode: shop rhythm for fixed online slots (docs/barbershop-mode/SPEC.md 4.30).
--
-- businesses.rhythm: the shop's grid numbers, e.g. {"slot":30,"expressMax":0,"overflowMax":0}.
-- employees.rhythm:  a barber's own numbers (hidden setting, not shown in the app yet); wins over the shop's.
-- NULL (default, every existing row) = the original rule: 60-min slots, express <= 15 min at x:45,
-- overflow <= 30 min. So nothing changes for any shop until a rhythm is chosen. The app validates the
-- values (lib/barbershop-rhythm.ts) and ignores anything malformed.
--
-- Additive and idempotent: two nullable columns, no default rewrite, no lock beyond a quick catalog change.
-- No new table, so no new grant: the existing table grants and RLS policies cover the new columns.

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS rhythm jsonb;
ALTER TABLE public.employees  ADD COLUMN IF NOT EXISTS rhythm jsonb;

COMMENT ON COLUMN public.businesses.rhythm IS 'Fixed-slot grid {slot, expressMax, overflowMax} in minutes; NULL = 60/15/30 (SPEC 4.30)';
COMMENT ON COLUMN public.employees.rhythm  IS 'Barber''s own fixed-slot grid, overrides the shop''s; NULL = use the shop''s (SPEC 4.30)';
