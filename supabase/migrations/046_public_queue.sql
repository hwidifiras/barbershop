-- Barbershop mode: public "En ce moment au salon" on the booking page (docs/barbershop-mode/SPEC.md 4.17).
-- businesses.show_public_queue: the shop's switch (Settings), off by default. Counts per barber only
-- (done, in the chair, waiting), never who. Additive only; no grants needed for a new column (migration 037).

ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS show_public_queue boolean NOT NULL DEFAULT false;
