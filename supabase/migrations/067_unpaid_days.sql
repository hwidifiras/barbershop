-- 067: how many days a "Terminé, pas encaissé" visit stays in Aujourd'hui's "À encaisser" box before it moves to the
-- "Non encaissés" page (SPEC 4.38). Owner's decision 2026-12-09: a shop setting, 2 days by default (today counts).
-- Additive and idempotent; the existing grants and RLS on public.businesses cover the new column. The code reads it
-- on its own and uses 2 when it is missing, so every screen keeps working before this runs.
alter table public.businesses add column if not exists unpaid_days smallint not null default 2;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'businesses_unpaid_days_range') then
    alter table public.businesses add constraint businesses_unpaid_days_range check (unpaid_days between 1 and 30);
  end if;
end $$;
