-- Barbershop mode: "Ce client a terminé ?" phone reminders (docs/barbershop-mode/SPEC.md 4.18).
-- Every 5 minutes, pg_cron asks the app (/api/cron/barber-nudge) to check for visits left open 20+ min
-- past their end while the barber's next client is due. The bearer token is read from Supabase Vault
-- (secret 'nudge_cron_secret', created separately, same value as Vercel's NUDGE_CRON_SECRET): it is never
-- stored in this file or in the job text.
--
-- Self-hosters: change the URL below, create the vault secret, set NUDGE_CRON_SECRET in the app.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('barber-nudge') where exists (select 1 from cron.job where jobname = 'barber-nudge');

select cron.schedule(
  'barber-nudge',
  '*/5 * * * *',
  $job$
  select net.http_post(
    url := 'https://www.we-discipline.com/api/cron/barber-nudge',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'nudge_cron_secret' limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $job$
);
