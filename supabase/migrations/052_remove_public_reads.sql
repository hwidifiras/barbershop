-- Security: any signed-in account (and anonymous visitors, where granted) could read every shop's barbers
-- (names, phones, emails), services and hours. The public booking page and /api/book read them on the
-- server with the service role, so these public policies are not needed. Each shop keeps full access to
-- its own rows through the tenant_access_* policies.
drop policy if exists public_read_employees_for_booking on public.employees;
drop policy if exists public_read_services_for_booking on public.services;
drop policy if exists public_read_business_hours on public.business_hours;
