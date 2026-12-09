-- 066: "Sme77" on the owner's Encaisser sheet (SPEC 4.37). When the owner forgives what a client did not pay, the
-- sale keeps the forgiven amount, so it never becomes kridi and can still be counted later (month report, client
-- page). 0 for every existing and ordinary sale.
-- Additive and idempotent: a new column with a constant default (no table rewrite on Postgres 11+), and a check that
-- it is never negative. The existing grants and RLS on public.transactions cover the new column. The code only writes
-- it on a Sme77 sale, so every other sale keeps working even before this runs.
alter table public.transactions add column if not exists forgiven numeric(10,2) not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'transactions_forgiven_not_negative') then
    alter table public.transactions add constraint transactions_forgiven_not_negative check (forgiven >= 0);
  end if;
end $$;
