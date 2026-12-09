-- 064: notification list in the header bell (docs/barbershop-mode/SPEC.md 4.35).
--
-- shop_events      : one row per phone notification the shop's server sends (new online booking, move request,
--                    automatic move answer, "Ce client a terminé ?", unusual bookings). Same title/body as the
--                    phone notification. Whether it is still "à traiter" is NOT stored: it is read live from the
--                    appointment each time the list opens, so it can never be out of date.
-- shop_event_reads : who has seen which event (each person has their own "seen"). Opening the bell or tapping
--                    the phone notification adds a row.
-- businesses.notif_center : the shop's switch (Réglages → Salon). Off by default; when off the bell stays the
--                    "notifications on this phone" bell (SPEC 4.34) and tapped notifications open as before.
--
-- Server only, like push_subscriptions: barbers have no direct database access, every read and write goes
-- through server code that checks the person's own shop. Additive and idempotent. The code treats a missing
-- table or column as "off", so nothing breaks before this runs.

create table if not exists public.shop_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('new_booking', 'move_request', 'move_auto', 'close_nudge', 'flood')),
  appointment_id uuid references public.appointments(id) on delete set null,
  -- Barbers who were notified; empty = every phone of the shop. The owner always sees every event.
  employee_ids uuid[] not null default '{}',
  owner_only boolean not null default false,
  tag text not null,
  title text not null,
  body text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists shop_events_business_created_idx on public.shop_events (business_id, created_at desc);

create table if not exists public.shop_event_reads (
  event_id uuid not null references public.shop_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

alter table public.shop_events enable row level security;
alter table public.shop_event_reads enable row level security;

-- Data API privileges (repo rule, tests/migration-grants-rule.test.js): server only, none for anon or signed-in users.
revoke all on public.shop_events from anon;
revoke all on public.shop_events from authenticated;
grant select, insert, update, delete on public.shop_events to service_role;
revoke all on public.shop_event_reads from anon;
revoke all on public.shop_event_reads from authenticated;
grant select, insert, update, delete on public.shop_event_reads to service_role;

alter table public.businesses add column if not exists notif_center boolean not null default false;
