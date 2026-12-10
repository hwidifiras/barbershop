-- 068: fixed service categories (SPEC 4.39, SCOPE §6 step S1, owner's decision 2026-12-10).
-- A shop picks its category from a fixed list (lib/barbershop-categories.ts) instead of typing it. The code is stored
-- here; the French label keeps being written in services.category, which the live code still reads.
-- Additive and idempotent: nullable column, no default, existing rows untouched (NULL = "not converted yet", shown
-- as today). The existing grants and RLS on public.services cover the new column.
-- Adding a category later: drop and re-create services_category_key_known with the longer list.
alter table public.services add column if not exists category_key text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'services_category_key_known') then
    alter table public.services add constraint services_category_key_known check (
      category_key is null or category_key in (
        'coupes', 'barbe', 'coiffage', 'soins_visage', 'soins_cheveux', 'couleur', 'epilation', 'enfants', 'mariage'
      )
    );
  end if;
end $$;
