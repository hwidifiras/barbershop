-- Barber logins (docs/barbershop-mode/SPEC.md 4.24).
--
-- A barber login gets NO direct database access: my_business_ids() (used by every shop table's row
-- security, generate_recurring_bookings and void_sale) now returns the owner's shop only. Before, an
-- employee linked by user_id saw everything in the shop. Barber screens read and write through the app's
-- server, which checks who is asking and what the owner allowed.
-- employees.access_login: the login name; employees.access_rights: the owner's switches.
create or replace function public.my_business_ids()
returns setof uuid
language sql
stable
security definer
set search_path to 'public'
as $function$
  select id from public.businesses where owner_id = auth.uid()
$function$;

alter table public.employees add column if not exists access_login text;
alter table public.employees add column if not exists access_rights jsonb not null default '{}'::jsonb;
create unique index if not exists employees_access_login on public.employees (lower(access_login)) where access_login is not null;
create unique index if not exists employees_user_id_unique on public.employees (user_id, business_id) where user_id is not null;
