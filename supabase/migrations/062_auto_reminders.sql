-- 062: automatic WhatsApp reminders the evening before (SPEC 4.32). Off by default.
-- Only used when the shop also has WhatsApp Business (Meta) credentials and an approved reminder template
-- (businesses.meta_whatsapp_phone_number_id / meta_whatsapp_access_token / wa_template_reminder, already present).
-- Additive and idempotent; the existing grants on public.businesses cover the new column.
alter table public.businesses add column if not exists auto_reminders boolean not null default false;
