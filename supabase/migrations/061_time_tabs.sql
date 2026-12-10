-- 061: booking page option "Heures en onglets" (SPEC 4.31). Off by default: the page keeps one list with
-- Matin / Après-midi / Soir headings unless the owner turns tabs on in Réglages → Salon.
-- Additive and idempotent; the existing grants on public.businesses cover the new column.
alter table public.businesses add column if not exists time_tabs boolean not null default false;
