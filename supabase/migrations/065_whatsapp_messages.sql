-- 065: WhatsApp messages to clients (docs/barbershop-mode/SPEC.md 4.36). Off by default.
--
-- The salon sends from its OWN WhatsApp Business number (its own Meta account). Nothing is sent unless the
-- owner turns businesses.wa_enabled on AND the number, token and webhook are connected in Réglages.
--
-- businesses.wa_enabled      : main switch (Réglages → WhatsApp).
-- businesses.wa_settings     : per-message switches and numbers (reminder hours, delay minutes, marketing rules,
--                              monthly budget). Read by lib/barbershop-wa.ts parseWaSettings(), which fills
--                              defaults, so '{}' is a valid value.
-- businesses.wa_quality      : the number's quality as Meta last reported it (GREEN / YELLOW / RED).
-- businesses.wa_pause        : spam protection. 'marketing' = marketing stopped, 'all' = only booking
--                              confirmations and cancellations still go out. Set automatically when Meta lowers
--                              the quality; only the owner's "Reprendre" clears it.
-- businesses.meta_app_secret : checks that webhook calls really come from Meta (signature).
-- businesses.wa_verify_token : the word Meta repeats once when the webhook is set up.
--
-- clients.wa_optin           : the client ticked "Recevoir mes confirmations et rappels sur WhatsApp".
-- clients.wa_marketing       : the client ticked the separate "offres du salon" box.
-- clients.wa_status          : 'ok' (a message was delivered) or 'unreachable' (Meta refused, e.g. 131026).
-- clients.wa_stopped_at      : the client answered STOP (or Meta says he stopped marketing): no marketing ever.
--
-- wa_messages                : one row per message (what, to whom, Meta's id, delivered/read/failed, cost).
--                              dedupe_key is unique per shop, so a message can never be sent twice.
--
-- Server only: no access for anon or signed-in users (every read goes through server code that checks the
-- owner's own shop). Additive and idempotent; the code treats missing columns as "off".

alter table public.businesses add column if not exists wa_enabled boolean not null default false;
alter table public.businesses add column if not exists wa_settings jsonb not null default '{}'::jsonb;
alter table public.businesses add column if not exists wa_quality text;
alter table public.businesses add column if not exists wa_pause text;
alter table public.businesses add column if not exists wa_pause_reason text;
alter table public.businesses add column if not exists wa_paused_at timestamptz;
alter table public.businesses add column if not exists meta_app_secret text;
alter table public.businesses add column if not exists wa_verify_token text;
alter table public.businesses drop constraint if exists businesses_wa_pause_check;
alter table public.businesses add constraint businesses_wa_pause_check check (wa_pause is null or wa_pause in ('marketing', 'all'));

alter table public.clients add column if not exists wa_optin boolean not null default false;
alter table public.clients add column if not exists wa_marketing boolean not null default false;
alter table public.clients add column if not exists wa_status text;
alter table public.clients add column if not exists wa_status_at timestamptz;
alter table public.clients add column if not exists wa_stopped_at timestamptz;
alter table public.clients drop constraint if exists clients_wa_status_check;
alter table public.clients add constraint clients_wa_status_check check (wa_status is null or wa_status in ('ok', 'unreachable'));

create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  kind text not null check (kind in ('confirm', 'move_ok', 'move_no', 'cancel', 'reminder', 'delay', 'comeback', 'test')),
  category text not null check (category in ('utility', 'marketing')),
  dedupe_key text not null,
  wamid text,
  status text not null default 'sending' check (status in ('sending', 'sent', 'delivered', 'read', 'failed')),
  error_code integer,
  error text,
  cost_usd numeric(8, 4) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists wa_messages_dedupe_idx on public.wa_messages (business_id, dedupe_key);
create unique index if not exists wa_messages_wamid_idx on public.wa_messages (wamid) where wamid is not null;
create index if not exists wa_messages_business_created_idx on public.wa_messages (business_id, created_at desc);

alter table public.wa_messages enable row level security;

-- Data API privileges (repo rule, tests/migration-grants-rule.test.js): server only, none for anon or signed-in users.
revoke all on public.wa_messages from anon;
revoke all on public.wa_messages from authenticated;
grant select, insert, update, delete on public.wa_messages to service_role;
