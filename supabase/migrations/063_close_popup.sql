-- 063: "Ce client a terminé ?" pop-up switch (SPEC 4.33). Off by default; Réglages → Salon turns it on.
-- Additive and idempotent; the existing grants on public.businesses cover the new column. The code reads it on
-- its own and treats a missing column as "off", so the screens keep working even before this runs.
alter table public.businesses add column if not exists close_popup boolean not null default false;
