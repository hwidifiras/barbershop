/**
 * POST /api/book
 * Server-side booking submission with Zod validation and rate limiting.
 * Replaces direct Supabase client calls from booking-form.tsx.
 */

import { NextRequest, NextResponse, after } from 'next/server'
import { notifyShop } from '@/lib/shop-events'
import { floodAlertPayload, moveRequestPayload, newBookingPayload } from '@/lib/barbershop-push'
import { floodAlertRef, floodCheck, type FloodCounts } from '@/lib/barbershop-flood'
import { checkBookingWindow } from '@/lib/barbershop-booking-window'
import { localYmd } from '@/lib/barbershop-today'
import { moveDueAt, moveTooLate, weekRule, WEEK_MS } from '@/lib/barbershop-week-rule'
import { z } from 'zod'
import DOMPurify from 'isomorphic-dompurify'
import { createServiceClient } from '@/lib/supabase/service'
import { rateLimit, getIp } from '@/lib/rate-limit'
import { isBarbershopMode } from '@/lib/vertical'
import { normalizePhone } from '@/lib/phone'
import { resolveBooking, type ResolvedBooking } from '@/lib/barbershop-cart'
import { computeEffectiveHours, checkSlotWithinHours, dayOfWeekFromDateString } from '@/lib/booking-availability'
import { checkGridStart, gridOverflows } from '@/lib/barbershop-grid'
import { resolveRhythm } from '@/lib/barbershop-rhythm'
import { poseColumns, visitPose, type VisitPose } from '@/lib/barbershop-pose'
import { minutesInTimezone } from '@/lib/barbershop-slots'

function sanitize(s: string): string {
  return DOMPurify.sanitize(s, { ALLOWED_TAGS: [] }).trim()
}

/** Convert a wall-clock date+time (e.g. "2024-03-15", "14:30") in a named IANA timezone to a UTC Date. */
function parseDateTimeInTz(date: string, time: string, timezone: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  const [hour, minute] = time.split(':').map(Number)
  // Use noon UTC on the same date as a stable reference to determine the TZ offset,
  // avoiding DST edge cases that only happen near midnight.
  const noonUtc = new Date(Date.UTC(year, month - 1, day, 12, 0))
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
    hour12: false,
  }).formatToParts(noonUtc)
  const get = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? '0')
  const localNoonMs = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'))
  const offsetMs = localNoonMs - noonUtc.getTime()
  // wall_clock = UTC + offset  →  UTC = wall_clock - offset
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - offsetMs)
}

const HOUR_MS = 60 * 60 * 1000

/** SPEC 4.28: counts for the flood guard, read from the database so every server instance sees the same. */
async function floodCounts(db: ReturnType<typeof createServiceClient>, businessId: string, clientId: string | null): Promise<FloodCounts> {
  const now = Date.now()
  if (clientId) {
    const { count } = await db.from('appointments').select('id', { count: 'exact', head: true })
      .eq('business_id', businessId).eq('client_id', clientId).eq('source', 'online')
      .gt('created_at', new Date(now - 24 * HOUR_MS).toISOString())
    return { isNewClient: false, newClientsLastHour: 0, newClientsLastDay: 0, phoneBookingsLastDay: count ?? 0 }
  }
  const since = (ms: number) => db.from('clients').select('id', { count: 'exact', head: true })
    .eq('business_id', businessId).gt('created_at', new Date(now - ms).toISOString())
  const [{ count: hour }, { count: day }] = await Promise.all([since(HOUR_MS), since(24 * HOUR_MS)])
  return { isNewClient: true, newClientsLastHour: hour ?? 0, newClientsLastDay: day ?? 0, phoneBookingsLastDay: 0 }
}

/** One phone alert to the owner per shop per hour (claimed in notification_log, unique ref_id/type/channel). */
async function alertFlood(db: ReturnType<typeof createServiceClient>, businessId: string): Promise<void> {
  const { error } = await db.from('notification_log').insert({ business_id: businessId, ref_id: floodAlertRef(businessId, new Date()), type: 'flood_alert', channel: 'push' })
  if (error) return
  await notifyShop(businessId, floodAlertPayload(), { kind: 'flood', ownerOnly: true })
}

const BookingSchema = z.object({
  businessId: z.string().uuid(),
  serviceId:  z.string().uuid(),
  // Barbershop mode only (docs/barbershop-mode/SPEC.md 4.12): supplements and offers. Ignored for other types.
  extraServiceIds: z.array(z.string().uuid()).max(10).optional(),
  offerId:    z.string().uuid().nullable().optional(),
  employeeId: z.string().uuid().nullable().optional(),
  date:       z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
  time:       z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format'),
  name:       z.string().min(1).max(100),
  phone:      z.string().max(30).optional().nullable(),
  email:      z.string().email().optional().nullable().or(z.literal('')),
  // SPEC 4.26: the client chose "ask to move" for this coming visit of his (barbershop mode only).
  moveOf:     z.string().uuid().nullable().optional(),
})

export async function POST(req: NextRequest) {
  // First layer: 20 attempts per IP per 10 minutes (in memory, per server instance; see the flood guard below)
  const ip = getIp(req)
  if (!rateLimit(ip, { limit: 20, windowMs: 10 * 60 * 1000 })) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }

  // Parse + validate input
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = BookingSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation_failed', details: parsed.error.flatten().fieldErrors },
      { status: 422 }
    )
  }

  const { businessId, serviceId, employeeId, date, time, phone, email, moveOf } = parsed.data
  const name = sanitize(parsed.data.name)

  if (!phone && !email) {
    return NextResponse.json(
      { error: 'contact_required', message: 'At least a phone number or email is required' },
      { status: 400 }
    )
  }

  const supabase = createServiceClient()

  // Verify the business exists and the service belongs to it; also fetch timezone
  const [{ data: service }, { data: biz }] = await Promise.all([
    supabase
      .from('services')
      .select('id, duration_min, price')
      .eq('id', serviceId)
      .eq('business_id', businessId)
      .eq('is_active', true)
      .maybeSingle(),
    supabase
      .from('businesses')
      .select('timezone, type, barbershop_mode, online_booking_enabled, fixed_slots, booking_opens_on, phone, move_auto_minutes, rhythm')
      .eq('id', businessId)
      .maybeSingle(),
  ])

  // Barbershop mode, dial 1 (docs/barbershop-mode/SPEC.md 4.10): a walk-in-only shop can turn
  // the public link off. Enforced here as well as in the page so a stale tab or a direct POST
  // cannot book. Only barbershop mode reads this flag; other business types are unaffected.
  if (isBarbershopMode(biz) && biz?.online_booking_enabled === false) {
    return NextResponse.json(
      { error: 'online_booking_disabled', message: 'Online booking is turned off for this business.' },
      { status: 403 }
    )
  }

  // SPEC 4.25: online booking opens on a date set by the shop; earlier dates are refused here too.
  if (isBarbershopMode(biz) && biz?.booking_opens_on && date < biz.booking_opens_on) {
    return NextResponse.json(
      { error: 'booking_not_open_yet', message: `Online booking opens on ${biz.booking_opens_on}.` },
      { status: 403 }
    )
  }

  // Barbershop mode: price, duration and the booking rules (supplements, offers, services switched
  // off online) are computed HERE from the database, never taken from the browser.
  let resolved: ResolvedBooking | null = null
  let pose: VisitPose | null = null // SPEC 4.41: the waiting window of this visit (barber free), if any
  if (isBarbershopMode(biz)) {
    const [{ data: allServices }, { data: allOffers }, { data: poseRows }, { data: hiddenRows }] = await Promise.all([
      supabase
        .from('services')
        .select('id, name, price, duration_min, kind, bookable_alone, bookable_online, is_active, includes, exclusive_group')
        .eq('business_id', businessId),
      parsed.data.offerId
        ? supabase.from('offers').select('id, name, price, service_ids, barber_ids, valid_from, valid_to, is_active').eq('business_id', businessId)
        : Promise.resolve({ data: [] }),
      // Read apart: if the pose columns are missing (migration 069 not run), booking works as before, without poses.
      supabase.from('services').select('id, duration_min, pose_after_min, pose_min').eq('business_id', businessId)
        .then((r) => (r.error ? { data: [] } : r)),
      // SPEC 4.42: extras hidden after a main service, read apart (missing column = every extra, as before).
      supabase.from('services').select('id, hidden_addons').eq('business_id', businessId)
        .then((r) => (r.error ? { data: [] as { id: string; hidden_addons: string[] | null }[] } : r)),
    ])
    const hiddenById = new Map((hiddenRows ?? []).map((h) => [h.id, h.hidden_addons ?? []]))
    resolved = resolveBooking({
      serviceId,
      extraServiceIds: parsed.data.extraServiceIds,
      offerId: parsed.data.offerId ?? null,
      employeeId: employeeId ?? null,
      date,
      services: ((allServices ?? []) as Parameters<typeof resolveBooking>[0]['services']).map((s) => ({ ...s, hidden_addons: hiddenById.get(s.id) ?? [] })),
      offers: (allOffers ?? []) as Parameters<typeof resolveBooking>[0]['offers'],
    })
    if (!resolved.ok) {
      return NextResponse.json(
        { error: resolved.error },
        { status: resolved.error === 'service_unavailable' ? 404 : 422 }
      )
    }
    // Two poses in one visit (e.g. an offer bundling two): one block, the safe side, like the booking page.
    const vp = visitPose(resolved.lines, new Map((poseRows ?? []).map((r) => [r.id, r])))
    pose = vp.ok ? vp.pose : null
  }

  if (!service) {
    return NextResponse.json({ error: 'service_not_found' }, { status: 404 })
  }

  // Audit fix 4: a chosen barber must be an active barber of this shop (the page only offers those). Without this
  // check a crafted request could book a deactivated barber or one from another shop.
  if (employeeId) {
    const { data: barber } = await supabase.from('employees').select('id')
      .eq('id', employeeId).eq('business_id', businessId).eq('is_active', true).maybeSingle()
    if (!barber) {
      console.warn('[api/book] barber not bookable', JSON.stringify({ businessId, employeeId }))
      return NextResponse.json({ error: 'barber_unavailable' }, { status: 409 })
    }
  }

  const totalDuration = resolved?.ok ? resolved.totalDuration : service.duration_min
  const totalPrice    = resolved?.ok ? resolved.totalPrice : service.price

  const timezone = biz?.timezone ?? 'UTC'

  // Audit fix 3 (SPEC 4.29): only the days the page offers (today .. +14 days) and never a time already passed,
  // even for a request sent without the page. Barbershop mode only.
  if (isBarbershopMode(biz)) {
    const now = new Date()
    const win = checkBookingWindow({ date, startsAt: parseDateTimeInTz(date, time, timezone), today: localYmd(now, timezone), opensOn: biz?.booking_opens_on ?? null, now })
    if (!win.ok) {
      console.warn('[api/book] outside booking window', JSON.stringify({ businessId, date, time, reason: win.reason }))
      return NextResponse.json({ error: 'outside_booking_window', reason: win.reason }, { status: 422 })
    }
  }

  // Server-side availability check — the client (booking-form.tsx) already
  // restricts the slot picker to open hours / outside break, but that's UI
  // convenience only. Nothing before this point stopped a direct POST from
  // requesting a time the business is actually closed for, so repeat the
  // same check here using the same shared logic (lib/booking-availability.ts)
  // the client uses to build effectiveHours in the first place.
  const { data: businessHours } = await supabase
    .from('business_hours')
    .select('day_of_week, is_open, open_time, close_time, break_start, break_end')
    .eq('business_id', businessId)

  const effectiveHours = computeEffectiveHours(businessHours ?? [])
  const dow = dayOfWeekFromDateString(date)
  const dayHours = effectiveHours.find((h) => h.day_of_week === dow)
  // Fixed slots (SPEC 4.21): an overflowing visit (coupe + soin) only needs its own hour inside opening hours,
  // so the last hour stays bookable; the grid check below decides the rest.
  // The shop's rhythm (SPEC 4.30); a barber's own rhythm, if any, is applied in the grid check below.
  const shopRhythm = resolveRhythm(biz?.rhythm)
  const gridOverflow = isBarbershopMode(biz) && !!biz?.fixed_slots && !pose && gridOverflows(totalDuration, shopRhythm)
  const slotCheck = checkSlotWithinHours(dayHours, time, gridOverflow ? shopRhythm.slot : totalDuration)

  if (!slotCheck.ok) {
    // Logged so a refused booking can be explained (e.g. hours changed while the page was open).
    console.warn('[api/book] outside_availability', JSON.stringify({ businessId, date, time, reason: slotCheck.reason, totalDuration }))
    const messages: Record<typeof slotCheck.reason, string> = {
      closed: 'This business is closed at the selected date. Please choose another day.',
      outside_hours: 'This time is outside business hours. Please choose another time.',
      break: 'This time falls during a break. Please choose another time.',
    }
    return NextResponse.json(
      { error: 'outside_availability', reason: slotCheck.reason, message: messages[slotCheck.reason] },
      { status: 400 }
    )
  }

  // Fixed hourly slots (SPEC 4.21): the start must follow the grid for the barber who gets the visit;
  // an overflowing visit (coupe + soin) holds only its own hour (blocks_until). Checked before the client
  // is saved, so a refused time leaves nothing behind.
  let assignedEmployeeId: string | null = employeeId ?? null
  let heldMin: number | null = null // an overflowing grid visit holds only its own slot (blocks_until)
  if (isBarbershopMode(biz) && biz?.fixed_slots && dayHours?.open_time && dayHours.close_time) {
    const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
    const grid = {
      open: toMin(dayHours.open_time), close: toMin(dayHours.close_time),
      breakStart: dayHours.break_start ? toMin(dayHours.break_start) : null, breakEnd: dayHours.break_end ? toMin(dayHours.break_end) : null,
    }
    // Each candidate barber with the rhythm that applies to him (his own, else the shop's).
    let empQuery = supabase.from('employees').select('id, rhythm').eq('business_id', businessId).eq('is_active', true)
    if (assignedEmployeeId) empQuery = empQuery.eq('id', assignedEmployeeId)
    const { data: emps } = await empQuery.order('id')
    const candidates = (emps ?? []).map((e) => ({ id: e.id, rhythm: resolveRhythm(biz?.rhythm, e.rhythm) }))
    let lastReason = 'taken'
    assignedEmployeeId = null
    for (const { id, rhythm } of candidates) {
      const { data: rows } = await supabase.rpc('get_booked_slots_grid', { p_business_id: businessId, p_date: date, p_employee_id: id })
      const busy = (rows ?? []).map((r) => ({ start: minutesInTimezone(r.starts_at, timezone), end: minutesInTimezone(r.ends_at, timezone) || 24 * 60, overflows: !!r.overflows }))
      const check = checkGridStart(grid, busy, toMin(time), totalDuration, rhythm, pose)
      if (check.ok) { assignedEmployeeId = id; heldMin = check.overflows ? check.blocksUntil - toMin(time) : null; break }
      lastReason = check.reason
    }
    if (!assignedEmployeeId) {
      console.warn('[api/book] fixed_slots refused', JSON.stringify({ businessId, date, time, totalDuration, reason: lastReason }))
      // Off the grid = the page showed times of an older rhythm (changed in Settings while it was open, SPEC 4.30):
      // tell it to reload the shop's rules instead of offering the same times again.
      if (lastReason === 'off_grid') {
        return NextResponse.json({ error: 'grid_changed', message: 'The shop changed its booking times. Please choose a time again.' }, { status: 409 })
      }
      return NextResponse.json({ error: 'slot_taken', message: 'This time slot is not available. Please choose another time.' }, { status: 409 })
    }
  }

  // Upsert client
  const barbershop = isBarbershopMode(biz)
  let clientId: string | null = null
  let hasTelegram = false
  let hasViber = false
  if (phone || email) {
    // BUG-8: search by all provided fields combined — avoids duplicate clients when
    // both phone and email are submitted but each matches a different existing record.
    // Matched via separate parameterized .eq() calls, never a hand-built PostgREST
    // .or() filter string — comma/parenthesis characters in a submitted phone/email
    // are structural in that syntax, so a raw filter string built from user input
    // could be extended into an unrelated OR clause and match a client this
    // booking has no business touching.
    type ClientMatch = { id: string; name: string; email: string | null; telegram_id: string | null; viber_user_id: string | null }
    let existing: ClientMatch | null = null
    if (phone) {
      if (barbershop) {
        // Barbershop mode: the phone number IS the client, however it was typed (spaces, +216, ...).
        const key = normalizePhone(phone)
        if (key) {
          const { data } = await supabase
            .from('clients')
            .select('id, name, email, telegram_id, viber_user_id')
            .eq('business_id', businessId)
            .eq('phone_key', key)
            .order('created_at', { ascending: true })
            .limit(1)
            .maybeSingle()
          existing = data
        }
      } else {
        const { data } = await supabase
          .from('clients')
          .select('id, name, email, telegram_id, viber_user_id')
          .eq('business_id', businessId)
          .eq('phone', phone)
          .maybeSingle()
        existing = data
      }
    }
    if (!existing && email) {
      const { data } = await supabase
        .from('clients')
        .select('id, name, email, telegram_id, viber_user_id')
        .eq('business_id', businessId)
        .eq('email', email)
        .maybeSingle()
      existing = data
    }

    // SPEC 4.28: flood guard. A known number is limited per day; new numbers are limited per shop, so a
    // script inventing numbers cannot fill the agenda. Checked before anything is saved.
    if (barbershop) {
      const flood = floodCheck(await floodCounts(supabase, businessId, existing?.id ?? null))
      if (!flood.ok) {
        console.warn('[api/book] flood guard', JSON.stringify({ businessId, reason: flood.reason }))
        if (flood.reason !== 'phone_day') after(() => alertFlood(supabase, businessId))
        return NextResponse.json(
          { error: 'too_many_bookings', reason: flood.reason, shopPhone: (biz as { phone?: string | null } | null)?.phone ?? null },
          { status: 429 }
        )
      }
    }

    if (existing) {
      clientId = existing.id
      hasTelegram = !!existing.telegram_id
      hasViber = !!existing.viber_user_id
      // BUG-10: update both name and email if different from stored value
      const updates: { name?: string; email?: string } = {}
      // Barbershop mode: the barber owns the client's name (fixed from the Clients page); a booking
      // typed with a different spelling must not overwrite it or it would undo the barber's fix.
      if (!barbershop && name && name !== existing.name) updates.name = name
      if (email && email !== existing.email) updates.email = email
      if (Object.keys(updates).length > 0) {
        await supabase.from('clients').update(updates).eq('id', existing.id)
      }
    } else {
      // BUG-9: fail fast if client creation fails — never book without a valid clientId
      const { data: newClient, error: insertErr } = await supabase
        .from('clients')
        .insert({
          business_id: businessId,
          name,
          phone: (barbershop ? normalizePhone(phone) : null) ?? (phone || null),
          email: email || null,
        })
        .select('id')
        .single()
      if (insertErr || !newClient) {
        console.error('[api/book] client insert error:', insertErr?.message)
        return NextResponse.json({ error: 'client_creation_failed' }, { status: 500 })
      }
      clientId = newClient.id
    }
  }

  // Create appointment — parse wall-clock time in the business timezone
  const startsAt = parseDateTimeInTz(date, time, timezone)
  const endsAt   = new Date(startsAt.getTime() + totalDuration * 60_000)

  // SPEC 4.26: one visit a week. A known client with a coming visit within 7 days may only ask to move it;
  // the same service again within 7 days of a done visit is refused (call the salon).
  let move: { oldId: string; oldStart: Date; oldEmployeeId: string | null; dueAt: Date } | null = null
  if (barbershop && clientId) {
    const { data: prior } = await supabase
      .from('appointments')
      .select('id, starts_at, status, service_id, move_state, employee_id, employees(name)')
      .eq('business_id', businessId).eq('client_id', clientId)
      .neq('status', 'cancelled')
      .gt('starts_at', new Date(startsAt.getTime() - WEEK_MS).toISOString())
      .lt('starts_at', new Date(startsAt.getTime() + WEEK_MS).toISOString())
    const now = new Date()
    const rule = weekRule(prior ?? [], startsAt, serviceId, now)
    const shopPhone = (biz as { phone?: string | null } | null)?.phone ?? null
    if (rule.kind === 'move_pending') {
      return NextResponse.json({ error: 'move_pending', existing: { startsAt: rule.visit.starts_at }, shopPhone }, { status: 409 })
    }
    if (rule.kind === 'same_service') {
      return NextResponse.json({ error: 'same_service_recently', existing: { startsAt: rule.visit.starts_at }, shopPhone }, { status: 409 })
    }
    if (rule.kind === 'move') {
      const row = (prior ?? []).find((p) => p.id === rule.visit.id)
      const barberName = (row?.employees as unknown as { name: string } | null)?.name ?? null
      if (moveOf !== rule.visit.id) {
        return NextResponse.json({ error: 'existing_appointment', existing: { id: rule.visit.id, startsAt: rule.visit.starts_at, barber: barberName } }, { status: 409 })
      }
      const oldStart = new Date(rule.visit.starts_at)
      if (moveTooLate(now, oldStart, startsAt)) {
        return NextResponse.json({ error: 'move_too_late', shopPhone }, { status: 409 })
      }
      const autoMinutes = (biz as { move_auto_minutes?: number } | null)?.move_auto_minutes ?? 120
      move = { oldId: rule.visit.id, oldStart, oldEmployeeId: row?.employee_id ?? null, dueAt: moveDueAt(now, autoMinutes, oldStart, startsAt) }
    }
  }

  const { data: appt, error: apptErr } = await supabase
    .from('appointments')
    .insert({
      business_id: businessId,
      client_id:   clientId,
      employee_id: assignedEmployeeId,
      ...(heldMin !== null ? { blocks_until: new Date(startsAt.getTime() + heldMin * 60_000).toISOString() } : {}),
      // SPEC 4.41: only sent when the visit has a pose, so shops without one insert exactly what they did before.
      ...(pose ? poseColumns(startsAt.getTime(), pose) : {}),
      service_id:  serviceId,
      starts_at:   startsAt.toISOString(),
      ends_at:     endsAt.toISOString(),
      price:       totalPrice,
      status:      move ? 'pending' : 'confirmed',
      source:      'online',
      ...(move ? { move_of: move.oldId, move_state: 'requested', move_due_at: move.dueAt.toISOString() } : {}),
      ...(resolved?.ok ? { offer_id: resolved.offerId, items_summary: resolved.summary } : {}),
    })
    .select('id')
    .single()

  if (apptErr || !appt) {
    // Trigger 034: no active employee exists to assign this booking to —
    // distinct from a real time conflict, so it gets an honest message
    // instead of "slot already booked".
    if (apptErr?.message?.includes('no_staff_available')) {
      return NextResponse.json(
        { error: 'no_staff_available', message: 'This business has no staff available to take bookings right now. Please contact them directly.' },
        { status: 409 }
      )
    }

    // Trigger 017: the DB raises 'slot_already_booked' when a concurrent
    // request wins the race for the same slot.
    // Migration 048 (SPEC 4.20): the barber is absent / the shop is closed then. Same answer as a taken
    // slot, so the page reloads the free times (which no longer include it).
    if (apptErr?.message?.includes('slot_already_booked') || apptErr?.message?.includes('barber_unavailable')) {
      return NextResponse.json(
        { error: 'slot_taken', message: 'This time slot was just taken. Please choose another time.' },
        { status: 409 }
      )
    }
    console.error('[api/book] insert error:', apptErr?.message)
    return NextResponse.json({ error: 'booking_failed' }, { status: 500 })
  }

  // Barbershop mode: keep the booking's lines (price and duration frozen at booking time) for the
  // calendar and the POS. The appointment itself is already valid without them (it carries the
  // total price, the end time and a readable summary), so a failure here is logged, not fatal.
  if (resolved?.ok) {
    const { error: itemsErr } = await supabase.from('appointment_items').insert(
      resolved.lines.map((l, i) => ({
        appointment_id: appt.id,
        business_id: businessId,
        service_id: l.service_id,
        name: l.name,
        price: l.price,
        duration_min: l.duration_min,
        position: i,
      }))
    )
    if (itemsErr) console.error('[api/book] appointment_items insert error:', itemsErr.message)
  }

  // Trigger notifications (fire-and-forget — non-blocking). A move request is not a confirmed booking yet.
  if (!move) fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/email/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${process.env.INTERNAL_API_SECRET ?? ''}`,
    },
    body: JSON.stringify({ appointmentId: appt.id, formEmail: email || null }),
  }).then(async (res) => {
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      console.error('[api/book] email/confirm failed:', res.status, text)
    }
  }).catch((err) => {
    console.error('[api/book] email/confirm fetch error:', err)
  })

  // Barbershop mode (SPEC 4.14): "Nouveau RDV" on the barber's phone. Runs after the response, so the
  // client never waits for it. The barber is read back because "Premier disponible" is assigned by the
  // database, not by this request.
  if (barbershop) {
    after(async () => {
      const { data: booked } = await supabase
        .from('appointments').select('employee_id, employees(name)').eq('id', appt.id).maybeSingle()
      const barber = (booked?.employees as unknown as { name: string } | null)?.name ?? null
      if (move) {
        // SPEC 4.26: the barbers of both visits (and the owner) are asked to accept or refuse.
        const payload = moveRequestPayload({ newAppointmentId: appt.id, clientName: name, oldStart: move.oldStart, newStart: startsAt, timezone })
        // No barber on the new visit = every phone of the shop, as before.
        await notifyShop(businessId, payload, {
          kind: 'move_request', appointmentId: appt.id,
          employeeIds: booked?.employee_id ? [booked.employee_id, move.oldEmployeeId] : [],
        })
        return
      }
      await notifyShop(businessId, newBookingPayload({
        appointmentId: appt.id,
        clientName: name,
        summary: resolved?.ok ? resolved.summary : null,
        startsAt,
        timezone,
        barberName: barber,
      }), { kind: 'new_booking', appointmentId: appt.id, employeeIds: [booked?.employee_id] })
    })
  }

  return NextResponse.json({ appointmentId: appt.id, clientId, hasTelegram, hasViber, moveRequested: !!move })
}
