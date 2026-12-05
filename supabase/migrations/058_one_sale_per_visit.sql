-- 058: one completed sale per visit (pilot audit 2026-12-05, fix 2).
-- A double tap on "Encaisser" (weak 4G), the browser's back button, or the owner and a barber charging the same
-- visit could record two sales: takings doubled and the client's totals wrong. The database now refuses a second
-- *completed* sale for the same appointment. A cancelled ("refunded") sale does not count, so "Annuler la vente"
-- and the kridi rollback still allow charging again. Sales without an appointment (walk-in sales) are not affected.
--
-- Additive and idempotent. Checked before writing: no appointment has two completed sales today.
-- If this ever fails with "could not create unique index", list the duplicates with:
--   select appointment_id, count(*) from public.transactions
--   where status = 'completed' and appointment_id is not null group by 1 having count(*) > 1;

create unique index if not exists transactions_one_completed_per_appointment
  on public.transactions (appointment_id)
  where status = 'completed' and appointment_id is not null;
