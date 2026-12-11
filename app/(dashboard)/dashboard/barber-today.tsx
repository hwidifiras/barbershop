// Server side of the barbershop "Today" screen (docs/barbershop-mode/SPEC.md 4.2). It only loads the
// shop's local day and hands it to the interactive TodayView. The standard dashboard is not touched.

import { createClient } from '@/lib/supabase/server'
import { loadMoveRequests } from '@/lib/barbershop-move'
import { MoveRequests } from '@/components/barbershop/move-requests'
import { decideMoveAsOwner } from './move-actions'
import { addDaysYmd, dayRangeIso, localYmd } from '@/lib/barbershop-today'
import { createServiceClient } from '@/lib/supabase/service'
import { closePopupOn } from '@/lib/barbershop-close-popup-flag'
import { unpaidDaysOf, unpaidLimits, unpaidPageCount } from '@/lib/barbershop-unpaid'
import { REMINDER_TYPE, remindable, reminderRef, type ReminderAppt } from '@/lib/barbershop-reminders'
import { AUTO_REMINDER_TYPE } from '@/lib/barbershop-auto-reminders'
import { CONFIRM_TYPE, CONFIRM_WINDOW_DAYS, toConfirm, waManualOn, type ConfirmAppt } from '@/lib/barbershop-wa-manual'
import { accentFor } from '@/lib/barbershop-theme'
import { TodayView, type TodayAppointment } from './today-view'

interface BusinessRow {
  id: string
  name: string
  slug: string
  currency: string
  timezone: string | null
  brand_color: string | null
  enabled_modules: string[] | null
}

const APPT_SELECT =
  'id, starts_at, ends_at, status, closed_at, pose_from, pose_until, price, items_summary, notes, source, recurring_id, occurrence_date, employee_id, service_id, client_id, clients(id, name, phone), services(id, name)'

export async function BarberToday({ business }: { business: BusinessRow }) {
  const supabase = await createClient()
  const tz = business.timezone ?? 'UTC'
  const nowMs = Date.now()
  const ymd = localYmd(new Date(nowMs), tz)
  const { from, to } = dayRangeIso(ymd, tz)
  const inventoryOn = (business.enabled_modules ?? []).includes('inventory')
  // SPEC 4.38: "À encaisser" keeps the shop's last N days (setting, default 2); older ones wait on Non encaissés.
  const { boxFrom } = unpaidLimits(nowMs, await unpaidDaysOf(supabase, business.id), tz)

  const [apptRes, barbersRes, servicesRes, hoursRes, revenueRes, ledgerRes, stockRes, offRes, unpaidRes] = await Promise.all([
    // SPEC 4.26: a time held for a move request is not a visit yet (it is shown in the requests card).
    supabase.from('appointments').select(APPT_SELECT).eq('business_id', business.id).or('move_state.is.null,move_state.neq.requested').gte('starts_at', from).lt('starts_at', to).order('starts_at'),
    supabase.from('employees').select('id, name, avatar_url, days_off').eq('business_id', business.id).eq('is_active', true).order('name'),
    supabase.from('services').select('id, name, price, duration_min, kind, bookable_alone, includes, exclusive_group, pose_after_min, pose_min').eq('business_id', business.id).eq('is_active', true).order('name'),
    supabase.from('business_hours').select('day_of_week, is_open, open_time, close_time, break_start, break_end').eq('business_id', business.id),
    supabase.from('transactions').select('amount').eq('business_id', business.id).eq('status', 'completed').gte('created_at', from).lt('created_at', to),
    supabase.from('client_ledger').select('kind, amount').eq('business_id', business.id).in('kind', ['credit', 'payment']).gte('created_at', from).lt('created_at', to),
    inventoryOn
      ? supabase.from('inventory_items').select('quantity, low_stock_threshold').eq('business_id', business.id)
      : Promise.resolve({ data: [] as { quantity: number; low_stock_threshold: number }[] }),
    // Today's absences / closures (SPEC 4.20).
    supabase.from('time_off').select('id, employee_id, starts_at, ends_at, note').eq('business_id', business.id).lt('starts_at', to).gt('ends_at', from),
    // "Terminé" but never paid, last N days ("À encaisser"). Older ones: the Non encaissés page (SPEC 4.38).
    supabase.from('appointments').select(APPT_SELECT).eq('business_id', business.id).eq('status', 'completed')
      .gte('starts_at', boxFrom).lt('starts_at', to).order('starts_at'),
  ])

  // Money really received today: sales (their received part) plus kridi repayments; kridi given is shown apart.
  const ledgerToday = ledgerRes.data ?? []
  const revenueToday = (revenueRes.data ?? []).reduce((t, r) => t + Number(r.amount), 0)
    + ledgerToday.filter((l) => l.kind === 'payment').reduce((t, l) => t + Number(l.amount), 0)
  const kridiToday = ledgerToday.filter((l) => l.kind === 'credit').reduce((t, l) => t + Number(l.amount), 0)
  const lowStock = (stockRes.data ?? []).filter((i) => Number(i.quantity) <= Number(i.low_stock_threshold)).length

  // Tomorrow's bookings for the one-tap reminders, and which of them were already opened.
  const tomorrow = addDaysYmd(ymd, 1)
  const next = dayRangeIso(tomorrow, tz)
  const { data: tomorrowRows } = await supabase
    .from('appointments')
    .select('id, starts_at, status, employee_id, items_summary, clients(name, phone), services(name)')
    .eq('business_id', business.id).or('move_state.is.null,move_state.neq.requested').gte('starts_at', next.from).lt('starts_at', next.to)
  const reminders = remindable((tomorrowRows ?? []) as unknown as ReminderAppt[])
  const refs = new Map(reminders.map((a) => [reminderRef(a.id, a.starts_at), a.id]))
  // notification_log is readable by the server only; limited to this shop and these bookings.
  const { data: marks } = refs.size
    ? await createServiceClient().from('notification_log').select('ref_id')
        .eq('business_id', business.id).in('type', [REMINDER_TYPE, AUTO_REMINDER_TYPE]).in('ref_id', [...refs.keys()])
    : { data: [] as { ref_id: string }[] }
  const remindedIds = (marks ?? []).map((m) => refs.get(m.ref_id)).filter((id): id is string => !!id)
  const tomorrowLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${tomorrow}T12:00:00Z`))

  // SPEC 4.43: new online bookings to confirm by WhatsApp, only when the shop turned manual messages on.
  let waConfirm: { rows: { id: string; starts_at: string; name: string; phone: string | null; summary: string; employee_id: string | null }[]; doneIds: string[] } | null = null
  if (await waManualOn(supabase, business.id)) {
    const since = new Date(nowMs - CONFIRM_WINDOW_DAYS * 86_400_000).toISOString()
    const { data: fresh } = await supabase.from('appointments')
      .select('id, starts_at, status, source, created_at, employee_id, items_summary, clients(name, phone), services(name)')
      .eq('business_id', business.id).eq('source', 'online').or('move_state.is.null,move_state.neq.requested')
      .gte('created_at', since).gt('starts_at', new Date(nowMs).toISOString())
    type Fresh = ConfirmAppt & { items_summary: string | null; clients: { name: string; phone: string | null } | null; services: { name: string } | null }
    const list = toConfirm((fresh ?? []) as unknown as Fresh[], nowMs).filter((a) => a.clients)
    const { data: done } = list.length
      ? await createServiceClient().from('notification_log').select('ref_id')
          .eq('business_id', business.id).eq('type', CONFIRM_TYPE).in('ref_id', list.map((a) => a.id))
      : { data: [] as { ref_id: string }[] }
    waConfirm = {
      rows: list.map((a) => ({ id: a.id, starts_at: a.starts_at, name: a.clients!.name, phone: a.clients!.phone, summary: a.items_summary ?? a.services?.name ?? '', employee_id: a.employee_id })),
      doneIds: (done ?? []).map((d) => d.ref_id),
    }
  }

  // Loyal clients' dates that could not be booked and are still not booked.
  const { data: skipRows } = await supabase.from('recurring_skips')
    .select('occurrence_date, recurring_bookings!inner(client_id, active)')
    .eq('business_id', business.id).eq('resolved', false).gte('occurrence_date', ymd)
  const skips = (skipRows ?? []).map((k) => ({ date: k.occurrence_date as string, r: k.recurring_bookings as unknown as { client_id: string; active: boolean } }))
    .filter((k) => k.r.active)
  const { data: bookedRows } = skips.length
    ? await supabase.from('appointments').select('client_id, starts_at').eq('business_id', business.id)
        .in('client_id', skips.map((k) => k.r.client_id)).not('status', 'in', '(cancelled,no_show)').gte('starts_at', from)
    : { data: [] as { client_id: string | null; starts_at: string }[] }
  const bookedDays = new Set((bookedRows ?? []).map((a) => `${a.client_id}|${localYmd(new Date(a.starts_at), tz)}`))
  const toReplace = skips.filter((k) => !bookedDays.has(`${k.r.client_id}|${k.date}`)).length

  // SPEC 4.26: move requests waiting for the owner's answer, above the day.
  const moves = await loadMoveRequests(business.id)
  const autoAction = (business as { move_auto_action?: string }).move_auto_action === 'refuse' ? 'refuse' : 'accept'

  return (
    <>
    {moves.length > 0 && (
      <div className="px-4 pt-4 max-w-3xl mx-auto">
        <MoveRequests rows={moves} timezone={tz} autoAction={autoAction} decide={decideMoveAsOwner} />
      </div>
    )}
    <TodayView
      closePopup={await closePopupOn(supabase, business.id)}
      business={{ id: business.id, name: business.name, slug: business.slug, currency: business.currency, timezone: tz }}
      ymd={ymd}
      nowMs={nowMs}
      accent={accentFor(business.brand_color)}
      barbers={barbersRes.data ?? []}
      services={(servicesRes.data ?? []).map((s) => ({ ...s, price: Number(s.price), includes: s.includes ?? [] }))}
      hours={hoursRes.data ?? []}
      hasHours={(hoursRes.data ?? []).length > 0}
      initialAppts={(apptRes.data ?? []) as unknown as TodayAppointment[]}
      revenueToday={revenueToday}
      kridiToday={kridiToday}
      lowStock={lowStock}
      reminders={reminders}
      remindedIds={remindedIds}
      tomorrowLabel={tomorrowLabel}
      timeOff={offRes.data ?? []}
      toReplace={toReplace}
      waConfirm={waConfirm}
      unpaid={(unpaidRes.data ?? []) as unknown as TodayAppointment[]}
      olderUnpaid={await unpaidPageCount(supabase, { id: business.id, timezone: business.timezone }, nowMs)}
    />
    </>
  )
}
