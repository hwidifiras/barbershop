// The barber's own screen (docs/barbershop-mode/SPEC.md 4.24): his visits, and what the owner allowed.
// Data is read on the server with the service client, always filtered by his shop and his employee id.
import { redirect } from 'next/navigation'
import { loadMoveRequests } from '@/lib/barbershop-move'
import { MoveRequests } from '@/components/barbershop/move-requests'
import { decideMoveAsBarber } from './actions'
import { getBarberActor } from '@/lib/barber-actor'
import { createServiceClient } from '@/lib/supabase/service'
import { closePopupOn } from '@/lib/barbershop-close-popup-flag'
import { accentFor } from '@/lib/barbershop-theme'
import { addDaysYmd, dayRangeIso, isYmd, localYmd, weekStartYmd } from '@/lib/barbershop-today'
import { balanceOf } from '@/lib/kridi'
import { periodRange } from '@/lib/barbershop-takings'
import { BarberHome, type MyVisit } from './barber-home'
import { Blocked } from './blocked'

export const dynamic = 'force-dynamic'

export default async function MoiPage(props: { searchParams: Promise<{ d?: string; close?: string }> }) {
  const actor = await getBarberActor()
  if (actor === 'none') redirect('/dashboard')
  if (actor === 'blocked') return <Blocked />

  const { d, close } = await props.searchParams
  const db = createServiceClient()
  const { business, employeeId, rights } = actor
  const tz = business.timezone
  const today = localYmd(new Date(), tz)
  const ymd = isYmd(d) ? d : today
  const { from, to } = dayRangeIso(ymd, tz)

  const [visitsRes, servicesRes] = await Promise.all([
    db.from('appointments')
      .select('id, starts_at, ends_at, status, pose_from, pose_until, price, items_summary, client_id, clients(name, phone), services(name)')
      .eq('business_id', business.id).eq('employee_id', employeeId).or('move_state.is.null,move_state.neq.requested').gte('starts_at', from).lt('starts_at', to).order('starts_at'),
    db.from('services').select('id, name, price, duration_min, kind, bookable_alone, includes, exclusive_group').eq('business_id', business.id).eq('is_active', true).order('name'),
  ])

  const owed: Record<string, number> = {}
  const clientIds = [...new Set((visitsRes.data ?? []).map((v) => v.client_id).filter((x): x is string => !!x))]
  if (rights.kridi && clientIds.length) {
    const { data: ledger } = await db.from('client_ledger').select('client_id, kind, amount').eq('business_id', business.id).in('client_id', clientIds)
    for (const id of clientIds) {
      const b = balanceOf((ledger ?? []).filter((l) => l.client_id === id))
      if (b > 0) owed[id] = b
    }
  }

  // His own money only, and only when allowed.
  let takings: { today: number; week: number; month: number; sales: number } | null = null
  if (rights.see_takings) {
    const month = periodRange('month', today, tz)
    const weekFrom = dayRangeIso(weekStartYmd(today), tz).from
    const since = weekFrom < month.from ? weekFrom : month.from
    const { data: tx } = await db.from('transactions').select('amount, created_at')
      .eq('business_id', business.id).eq('employee_id', employeeId).eq('status', 'completed').gte('created_at', since)
    const sum = (start: string) => (tx ?? []).filter((t) => Date.parse(t.created_at) >= Date.parse(start)).reduce((s, t) => s + Number(t.amount), 0)
    takings = {
      today: sum(dayRangeIso(today, tz).from), week: sum(weekFrom), month: sum(month.from),
      sales: (tx ?? []).filter((t) => Date.parse(t.created_at) >= Date.parse(dayRangeIso(today, tz).from)).length,
    }
  }

  const absences = rights.own_absences
    ? (await db.from('time_off').select('id, starts_at, ends_at').eq('business_id', business.id).eq('employee_id', employeeId)
        .gt('ends_at', new Date().toISOString()).order('starts_at')).data ?? []
    : []

  // SPEC 4.26: move requests about his own visits, when the owner lets him manage bookings.
  const moves = rights.manage_bookings ? await loadMoveRequests(business.id, employeeId) : []
  const { data: shopMove } = await db.from('businesses').select('move_auto_action').eq('id', business.id).maybeSingle()

  return (
    <>
    {moves.length > 0 && (
      <div className="px-4 pt-4 max-w-lg mx-auto">
        <MoveRequests rows={moves} timezone={tz} autoAction={shopMove?.move_auto_action === 'refuse' ? 'refuse' : 'accept'} decide={decideMoveAsBarber} />
      </div>
    )}
    <BarberHome
      closePopup={await closePopupOn(db, business.id)}
      openClose={close && /^[0-9a-f-]{36}$/i.test(close) ? close : null}
      business={{ name: business.name, currency: business.currency, timezone: tz }}
      barberName={actor.name} rights={rights} accent={accentFor(business.brand_color)}
      ymd={ymd} today={today} prev={addDaysYmd(ymd, -1)} next={addDaysYmd(ymd, 1)}
      visits={(visitsRes.data ?? []) as unknown as MyVisit[]}
      services={(servicesRes.data ?? []).map((s) => ({ ...s, price: Number(s.price), includes: s.includes ?? [] }))}
      owed={owed} takings={takings} absences={absences}
    />
    </>
  )
}
