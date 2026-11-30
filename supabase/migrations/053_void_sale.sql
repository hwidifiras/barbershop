-- "Annuler la vente" (docs/barbershop-mode/SPEC.md 4.23): cancel a wrong sale, all or nothing.
-- The sale is kept and marked 'refunded' (every screen counts only 'completed' sales), the kridi it created
-- is removed, the client's totals are recalculated and the visit goes back to "Terminé" (to be paid again).
-- Refused when the client already repaid part of that kridi (the balance would become negative).
create or replace function public.void_sale(p_transaction_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  t        public.transactions%rowtype;
  v_credit numeric := 0;
  v_balance numeric := 0;
begin
  select * into t from public.transactions where id = p_transaction_id for update;
  if not found or t.business_id not in (select public.my_business_ids()) then
    return 'not_found';
  end if;
  if t.status <> 'completed' then
    return 'already';
  end if;

  select coalesce(sum(amount), 0) into v_credit from public.client_ledger
    where transaction_id = t.id and kind = 'credit';
  if v_credit > 0 then
    select coalesce(sum(case when kind = 'credit' then amount else -amount end), 0) into v_balance
      from public.client_ledger where business_id = t.business_id
      and client_id = (select client_id from public.client_ledger where transaction_id = t.id and kind = 'credit' limit 1);
    if v_balance < v_credit then
      return 'kridi_repaid';
    end if;
    delete from public.client_ledger where transaction_id = t.id and kind = 'credit';
  end if;

  update public.transactions set status = 'refunded' where id = t.id;

  if t.client_id is not null then
    update public.clients set
      total_visits = (select count(*) from public.transactions where client_id = t.client_id and status = 'completed'),
      total_spent = (select coalesce(sum(amount), 0) from public.transactions where client_id = t.client_id and status = 'completed'),
      last_visit_at = (select max(created_at) from public.transactions where client_id = t.client_id and status = 'completed')
    where id = t.client_id;
  end if;

  if t.appointment_id is not null
     and not exists (select 1 from public.transactions x where x.appointment_id = t.appointment_id and x.status = 'completed') then
    update public.appointments set status = 'completed' where id = t.appointment_id and status = 'paid';
  end if;
  return 'ok';
end;
$$;
revoke all on function public.void_sale(uuid) from public, anon;
grant execute on function public.void_sale(uuid) to authenticated;
