-- Manual WhatsApp messages (docs/barbershop-mode/SPEC.md 4.43). Additive and idempotent.
--
-- businesses.wa_manual: the shop's "Messages WhatsApp à la main" switch (Réglages → Salon). Off by default for
--   every shop: the WhatsApp buttons stay as before until the owner turns it on.
-- No new table, function or grant: follows the existing grants and RLS of public.businesses. Marks of opened
-- messages go to notification_log (type 'confirm_manual' / 'reminder_manual'), written by the server only.

alter table public.businesses add column if not exists wa_manual boolean not null default false;

comment on column public.businesses.wa_manual is
  'Manual WhatsApp messages: ready texts, À confirmer, reminders on /moi (SPEC 4.43). Off by default.';
