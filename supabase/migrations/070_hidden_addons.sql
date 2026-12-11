-- Extras offered after a main service (docs/barbershop-mode/SPEC.md 4.42). Additive and idempotent.
--
-- services.hidden_addons: on a main service, the extras NOT offered online after it (e.g. Barbe hides Protéine pro).
--   Empty (the default, every existing row) = every extra is offered, exactly as before.
--   Read by the booking page and /api/book; the owner's and barbers' own screens are not limited.
-- No new table, function or grant: the column follows the existing grants and RLS of public.services.

alter table public.services add column if not exists hidden_addons uuid[] not null default '{}';

comment on column public.services.hidden_addons is
  'Main service: extras not offered online after it (SPEC 4.42). Empty = every extra, as before.';
