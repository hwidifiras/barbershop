'use server'

// Everything a barber login can change (SPEC 4.24). Each action re-checks who is asking, that the visit is
// his own, and that the owner allowed it; prices are computed here, never taken from the phone.

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getBarberActor, type BarberActor } from '@/lib/barber-actor'
import { createServiceClient } from '@/lib/supabase/service'
import { findClientByPhone } from '@/lib/client-identity'
import { normalizePhone } from '@/lib/phone'
import { balanceOf, splitPayment } from '@/lib/kridi'
import { previewSelection, type CartService } from '@/lib/barbershop-cart'
import { checkSlotWithinHours, computeEffectiveHours, dayOfWeekFromDateString } from '@/lib/booking-availability'
import { minutesInTimezone } from '@/lib/barbershop-slots'
import { dayRangeIso, localYmd, nextFreeStart, zonedDateTime } from '@/lib/barbershop-today'
import { absenceBusy, absenceRange, absencesOn, type TimeOff } from '@/lib/barbershop-absence'
import { barberMaySettle } from '@/lib/barbershop-move'
import { poseColumns, splitBooked, visitPose } from '@/lib/barbershop-pose'

export type ActionResult = { ok: true } | { ok: false; error: 'not_allowed' | 'taken' | 'closed' | 'no_slot' | 'invalid' | 'already' | 'failed' }

const no = (error: Extract<ActionResult, { ok: false }>['error']): ActionResult => ({ ok: false, error })
const done = (): ActionResult => { revalidatePath('/moi'); return { ok: true } }
const uuid = z.string().uuid()
const Ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const Hhmm = z.string().regex(/^\d{2}:\d{2}$/)
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }

async function actor(): Promise<BarberActor | null> {
  const a = await getBarberActor()
  return typeof a === 'string' ? null : a
}

async function ownVisit(a: BarberActor, id: string) {
  if (!uuid.safeParse(id).success) return null
  const { data } = await createServiceClient().from('appointments')
    .select('id, status, starts_at, ends_at, price, client_id, service_id, services(name)')
    .eq('id', id).eq('business_id', a.business.id).eq('employee_id', a.employeeId).maybeSingle()
  return data
}

/** Is [start, end) inside opening hours and outside this barber's absences? */
async function openFor(a: BarberActor, ymd: string, time: string, durationMin: number): Promise<boolean> {
  const db = createServiceClient()
  const tz = a.business.timezone
  const { from, to } = dayRangeIso(ymd, tz)
  const [{ data: hours }, { data: off }, { data: me }] = await Promise.all([
    db.from('business_hours').select('day_of_week, is_open, open_time, close_time, break_start, break_end').eq('business_id', a.business.id),
    db.from('time_off').select('id, employee_id, starts_at, ends_at, note').eq('business_id', a.business.id).lt('starts_at', to).gt('ends_at', from),
    db.from('employees').select('id, days_off').eq('id', a.employeeId).single(),
  ])
  const day = computeEffectiveHours(hours ?? []).find((h) => h.day_of_week === dayOfWeekFromDateString(ymd))
  if (!checkSlotWithinHours(day, time, durationMin).ok) return false
  const start = toMin(time)
  return !absenceBusy(absencesOn(ymd, tz, (off ?? []) as TimeOff[], me ? [me] : []), a.employeeId)
    .some((r) => start < minutesInTimezone(r.ends_at, tz) && start + durationMin > minutesInTimezone(r.starts_at, tz))
}

export async function setVisitStatus(id: string, status: 'completed' | 'no_show' | 'confirmed' | 'cancelled', endedAt?: string): Promise<ActionResult> {
  const a = await actor()
  const v = a && (await ownVisit(a, id))
  if (!a || !v) return no('not_allowed')
  const open = v.status === 'pending' || v.status === 'confirmed'
  const allowed =
    status === 'completed' || status === 'no_show' ? open
    : status === 'cancelled' ? open && a.rights.manage_bookings
    : status === 'confirmed' ? v.status === 'no_show' || (v.status === 'cancelled' && a.rights.manage_bookings)
    : false
  if (!allowed) return no('not_allowed')
  const at = endedAt ? Date.parse(endedAt) : NaN
  const closedAt = status === 'completed' && at >= Date.parse(v.starts_at) && at <= Date.now() ? new Date(at).toISOString() : undefined
  const { error } = await createServiceClient().from('appointments')
    .update(closedAt ? { status, closed_at: closedAt } : { status }).eq('id', v.id)
  if (error) return no(error.message.includes('slot_already_booked') ? 'taken' : 'failed')
  return done()
}

/** Encaisser. `received` empty = the full price; less than the price is kridi (only if allowed). */
export async function chargeVisit(id: string, received: string): Promise<ActionResult> {
  const a = await actor()
  const v = a && (await ownVisit(a, id))
  if (!a || !v || !['pending', 'confirmed', 'completed'].includes(v.status)) return no('not_allowed')
  const db = createServiceClient()
  const { data: existing } = await db.from('transactions').select('id').eq('appointment_id', v.id).eq('status', 'completed').limit(1)
  if (existing?.length) return no('already')

  const [{ data: lines }, { data: service }, { data: client }] = await Promise.all([
    db.from('appointment_items').select('service_id, name, price').eq('appointment_id', v.id).order('position'),
    v.service_id ? db.from('services').select('price').eq('id', v.service_id).maybeSingle() : Promise.resolve({ data: null }),
    v.client_id ? db.from('clients').select('id, name, phone').eq('id', v.client_id).eq('business_id', a.business.id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const total = Number(v.price ?? service?.price ?? 0)
  const split = splitPayment(total, typeof received === 'string' ? received.slice(0, 12) : '')
  if (split.kridi > 0 && !(a.rights.kridi && client?.name?.trim() && normalizePhone(client.phone))) return no('not_allowed')
  const serviceName = (v.services as unknown as { name: string } | null)?.name ?? 'Prestation'
  const items = lines?.length && Math.abs(lines.reduce((s, l) => s + Number(l.price), 0) - total) < 0.001
    ? lines.map((l) => ({ service_id: l.service_id, name: l.name, price: Number(l.price), qty: 1 }))
    : [{ service_id: v.service_id, name: lines?.length ? lines.map((l) => l.name).join(' + ') : serviceName, price: total, qty: 1 }]

  const { data: tx, error } = await db.from('transactions').insert({
    business_id: a.business.id, appointment_id: v.id, client_id: v.client_id, employee_id: a.employeeId,
    amount: split.received, payment_method: 'cash', status: 'completed', items,
  }).select('id').single()
  // Migration 058: the database refuses a second completed sale for this visit (double tap, owner at the same time).
  if (error?.code === '23505') return no('already')
  if (error || !tx) return no('failed')
  if (split.kridi > 0 && client) {
    const { error: kErr } = await db.from('client_ledger').insert({
      business_id: a.business.id, client_id: client.id, kind: 'credit', amount: split.kridi, transaction_id: tx.id,
    })
    if (kErr) {
      await db.from('transactions').update({ status: 'refunded' }).eq('id', tx.id)
      return no('failed')
    }
  }
  const { error: paidErr } = await db.from('appointments').update({ status: 'paid' }).eq('id', v.id)
  if (paidErr) console.error('[moi] mark paid:', paidErr.message)
  return done()
}

/** A client of one of his visits pays back some kridi. */
export async function collectKridi(visitId: string, amount: string): Promise<ActionResult> {
  const a = await actor()
  const v = a && (await ownVisit(a, visitId))
  if (!a || !v?.client_id || !a.rights.kridi) return no('not_allowed')
  const value = Math.round(Number(amount.replace(',', '.')) * 1000) / 1000
  const db = createServiceClient()
  const { data: entries } = await db.from('client_ledger').select('kind, amount').eq('business_id', a.business.id).eq('client_id', v.client_id)
  if (!(value > 0) || value > balanceOf(entries ?? [])) return no('invalid')
  const { error } = await db.from('client_ledger').insert({ business_id: a.business.id, client_id: v.client_id, kind: 'payment', amount: value })
  return error ? no('failed') : done()
}

const NewVisit = z.object({
  serviceId: uuid, extras: z.array(uuid).max(10), name: z.string().max(80), phone: z.string().max(30),
  date: Ymd.optional(), time: Hhmm.optional(),
})

/** Client sans RDV (now, next free time), or a booking at a chosen time when he manages his bookings. */
export async function addVisit(input: unknown): Promise<ActionResult> {
  const a = await actor()
  const p = NewVisit.safeParse(input)
  if (!a || !p.success) return no('invalid')
  const planned = !!p.data.date && !!p.data.time
  if (planned && !a.rights.manage_bookings) return no('not_allowed')
  const db = createServiceClient()
  const tz = a.business.timezone
  const { data: services } = await db.from('services')
    .select('id, name, price, duration_min, kind, bookable_alone, includes, exclusive_group').eq('business_id', a.business.id).eq('is_active', true)
  const cart: CartService[] = (services ?? []).map((s) => ({
    id: s.id, name: s.name, price: Number(s.price), duration_min: s.duration_min, kind: s.kind === 'supplement' ? 'supplement' : 'main',
    bookable_alone: !!s.bookable_alone, bookable_online: true, is_active: true, includes: s.includes ?? [], exclusive_group: s.exclusive_group ?? null,
  }))
  const service = cart.find((s) => s.id === p.data.serviceId)
  if (!service) return no('invalid')
  const totals = previewSelection({ service, offer: null, services: cart, extras: p.data.extras.map((id) => cart.find((s) => s.id === id)).filter((s): s is CartService => !!s) })
  // SPEC 4.41: pose numbers read apart (a missing column = no pose, as before). The visit is placed as one block.
  const { data: poseRows } = await db.from('services').select('id, duration_min, pose_after_min, pose_min').eq('business_id', a.business.id)
    .then((r) => (r.error ? { data: [] } : r))
  const vp = visitPose(totals.lines, new Map((poseRows ?? []).map((r) => [r.id, r])))
  const pose = vp.ok ? vp.pose : null

  const today = localYmd(new Date(), tz)
  const ymd = planned ? p.data.date! : today
  if (ymd < today) return no('invalid')
  let startMin: number
  if (planned) {
    if (!(await openFor(a, ymd, p.data.time!, totals.totalDuration))) return no('closed')
    startMin = toMin(p.data.time!)
  } else {
    const { from, to } = dayRangeIso(ymd, tz)
    const [{ data: hours }, { data: visits }, { data: off }, { data: me }] = await Promise.all([
      db.from('business_hours').select('day_of_week, is_open, open_time, close_time, break_start, break_end').eq('business_id', a.business.id),
      db.from('appointments').select('starts_at, ends_at, pose_from, pose_until').eq('business_id', a.business.id).eq('employee_id', a.employeeId)
        .not('status', 'in', '(cancelled,no_show)').gte('starts_at', from).lt('starts_at', to),
      db.from('time_off').select('id, employee_id, starts_at, ends_at, note').eq('business_id', a.business.id).lt('starts_at', to).gt('ends_at', from),
      db.from('employees').select('id, days_off').eq('id', a.employeeId).single(),
    ])
    const busy = [...(visits ?? []).flatMap(splitBooked), ...absenceBusy(absencesOn(ymd, tz, (off ?? []) as TimeOff[], me ? [me] : []), a.employeeId)]
      .map((r) => ({ start: minutesInTimezone(r.starts_at, tz), end: minutesInTimezone(r.ends_at, tz) || 24 * 60 }))
    const free = nextFreeStart({
      dayHours: computeEffectiveHours(hours ?? []).find((h) => h.day_of_week === dayOfWeekFromDateString(ymd)),
      durationMin: totals.totalDuration, busy, nowMinutes: minutesInTimezone(new Date().toISOString(), tz),
    })
    if (free === null) return no('no_slot')
    startMin = free
  }

  // The client: found by number (his name is not shown to the barber), or created when a name is given.
  let clientId: string | null = null
  const phone = p.data.phone.trim()
  const name = p.data.name.trim()
  if (phone) clientId = (await findClientByPhone(db, a.business.id, phone))?.id ?? null
  if (!clientId && name) {
    const { data: created, error } = await db.from('clients')
      .insert({ business_id: a.business.id, name, phone: normalizePhone(phone) ?? (phone || null) }).select('id').single()
    if (error || !created) return no('failed')
    clientId = created.id
  }

  const startsAt = zonedDateTime(ymd, startMin, tz)
  const { data: appt, error } = await db.from('appointments').insert({
    business_id: a.business.id, client_id: clientId, employee_id: a.employeeId, service_id: service.id,
    starts_at: startsAt.toISOString(), ends_at: new Date(startsAt.getTime() + totals.totalDuration * 60_000).toISOString(),
    status: 'confirmed', source: 'manual', price: totals.totalPrice,
    ...(totals.lines.length > 1 ? { items_summary: totals.summary } : {}),
    ...(pose ? poseColumns(startsAt.getTime(), pose) : {}),
  }).select('id').single()
  if (error || !appt) return no(error?.message.includes('slot_already_booked') ? 'taken' : 'failed')
  if (totals.lines.length > 1) {
    const { error: iErr } = await db.from('appointment_items').insert(totals.lines.map((l, i) => ({
      appointment_id: appt.id, business_id: a.business.id, service_id: l.service_id, name: l.name, price: l.price, duration_min: l.duration_min, position: i,
    })))
    if (iErr) {
      await db.from('appointments').delete().eq('id', appt.id)
      return no('failed')
    }
  }
  return done()
}

export async function moveVisit(id: string, date: string, time: string): Promise<ActionResult> {
  const a = await actor()
  const v = a && (await ownVisit(a, id))
  if (!a || !v || !a.rights.manage_bookings || !['pending', 'confirmed'].includes(v.status)) return no('not_allowed')
  if (!Ymd.safeParse(date).success || !Hhmm.safeParse(time).success || date < localYmd(new Date(), a.business.timezone)) return no('invalid')
  const duration = Math.max(5, Math.round((Date.parse(v.ends_at) - Date.parse(v.starts_at)) / 60_000))
  if (!(await openFor(a, date, time, duration))) return no('closed')
  const startsAt = zonedDateTime(date, toMin(time), a.business.timezone)
  const db = createServiceClient()
  const { error } = await db.from('appointments')
    .update({ starts_at: startsAt.toISOString(), ends_at: new Date(startsAt.getTime() + duration * 60_000).toISOString() }).eq('id', v.id)
  if (error) return no(error.message.includes('slot_already_booked') ? 'taken' : 'failed')
  await db.from('notification_log').delete().eq('business_id', a.business.id).eq('ref_id', v.id).in('type', ['reminder_24h', 'reminder_1h'])
  return done()
}

export async function addOwnAbsence(input: { from: string; to: string; allDay: boolean; startTime: string; endTime: string }): Promise<ActionResult> {
  const a = await actor()
  if (!a || !a.rights.own_absences) return no('not_allowed')
  if (!Ymd.safeParse(input.from).success || !Ymd.safeParse(input.to).success) return no('invalid')
  const range = absenceRange({ ...input, allDay: input.allDay || input.from !== input.to }, a.business.timezone)
  if (!range) return no('invalid')
  const { error } = await createServiceClient().from('time_off').insert({ business_id: a.business.id, employee_id: a.employeeId, ...range })
  return error ? no('failed') : done()
}

export async function deleteOwnAbsence(id: string): Promise<ActionResult> {
  const a = await actor()
  if (!a || !a.rights.own_absences || !uuid.safeParse(id).success) return no('not_allowed')
  const { error } = await createServiceClient().from('time_off').delete()
    .eq('id', id).eq('business_id', a.business.id).eq('employee_id', a.employeeId)
  return error ? no('failed') : done()
}

/** SPEC 4.26: a barber with "manage bookings" settles a move request about one of his own visits. */
export async function decideMoveAsBarber(id: string, accept: boolean): Promise<ActionResult> {
  const a = await actor()
  if (!a || !a.rights.manage_bookings || !uuid.safeParse(id).success) return no('not_allowed')
  if (!(await barberMaySettle(a.business.id, a.employeeId, id))) return no('not_allowed')
  const { data, error } = await createServiceClient().rpc('decide_move', { p_new_id: id, p_accept: accept, p_state: accept ? 'accepted' : 'refused' })
  if (error) return no('failed')
  if (data === 'already') return no('already')
  return data === 'ok' ? done() : no('failed')
}
