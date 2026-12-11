// "Do I already have an appointment?" for the public barbershop booking page
// (docs/barbershop-mode/SPEC.md 4.9). Given a phone number it returns ONLY the day/time and the barber
// of the caller's upcoming appointments in the next 7 days: no name, service, price or contact details.
// An unknown number and a number with nothing booked look the same. Rate limited per IP and per number.
// When the shop turned on the delay estimate (SPEC 4.16), today's appointment also carries the estimated
// delay (minutes + time to arrive) and the line in front of them (SPEC 4.17: how many done, in the chair,
// ahead), computed from that barber's day; never who the other clients are.

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/service'
import { rateLimit, getIp } from '@/lib/rate-limit'
import { isBarbershopMode } from '@/lib/vertical'
import { normalizePhone } from '@/lib/phone'
import { delayNotice, estimateDelays, queueFor, type ClientQueue } from '@/lib/barbershop-delay'
import { dayRangeIso, localYmd } from '@/lib/barbershop-today'

const Schema = z.object({
  businessId: z.string().uuid(),
  phone: z.string().max(30),
})

const DAY_MS = 24 * 60 * 60 * 1000

export async function POST(req: NextRequest) {
  const ip = getIp(req)
  if (!rateLimit(`lookup:${ip}`, { limit: 20, windowMs: 10 * 60 * 1000 })) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }

  let body: unknown
  try { body = await req.json() } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }) }
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'validation_failed' }, { status: 422 })
  const { businessId, phone } = parsed.data

  const key = normalizePhone(phone)
  if (!key) return NextResponse.json({ appointments: [] })

  // Hammering one number (to guess whose it is) is capped no matter how many IPs are used.
  if (!rateLimit(`lookup-key:${businessId}:${key}`, { limit: 10, windowMs: 10 * 60 * 1000 })) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }

  const supabase = createServiceClient()
  const { data: biz } = await supabase.from('businesses').select('type, barbershop_mode, show_delay_estimate, timezone').eq('id', businessId).maybeSingle()
  if (!isBarbershopMode(biz)) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  const { data: clients } = await supabase.from('clients').select('id').eq('business_id', businessId).eq('phone_key', key)
  const ids = (clients ?? []).map((c) => c.id)
  if (ids.length === 0) return NextResponse.json({ appointments: [] })

  const now = Date.now()
  const showDelay = !!biz?.show_delay_estimate
  // With the delay estimate on, a booking whose time has passed but that is still waiting today stays listed.
  const listedAfter = showDelay ? now - 3 * 60 * 60 * 1000 : now
  const { data: appts } = await supabase
    .from('appointments')
    .select('id, starts_at, employee_id, move_state, employees(name)')
    .eq('business_id', businessId)
    .in('client_id', ids)
    .in('status', ['pending', 'confirmed'])
    .gt('ends_at', new Date(listedAfter).toISOString())
    .lt('starts_at', new Date(now + 7 * DAY_MS).toISOString())
    .order('starts_at', { ascending: true })
    .limit(3)

  // Delay of today's appointments: one query per barber concerned (a client rarely has more than one).
  const tz = biz?.timezone ?? 'UTC'
  const today = localYmd(new Date(now), tz)
  const delays = new Map<string, { minutes: number; arriveAt: string }>()
  const queues = new Map<string, ClientQueue>() // SPEC 4.17: counts only, never who
  if (showDelay) {
    const { from, to } = dayRangeIso(today, tz)
    const todays = (appts ?? []).filter((a) => a.employee_id && a.starts_at >= from && a.starts_at < to)
    for (const employeeId of new Set(todays.map((a) => a.employee_id as string))) {
      const { data: day } = await supabase.from('appointments')
        .select('id, starts_at, ends_at, status, closed_at, pose_from, pose_until')
        .eq('business_id', businessId).eq('employee_id', employeeId)
        .gte('starts_at', from).lt('starts_at', to)
      const result = estimateDelays(day ?? [], now)
      for (const a of todays.filter((x) => x.employee_id === employeeId)) {
        const notice = delayNotice(result, a)
        if (notice) delays.set(a.id, { minutes: notice.minutes, arriveAt: new Date(notice.arriveAt).toISOString() })
        const queue = queueFor(day ?? [], now, a.id)
        if (queue) queues.set(a.id, queue)
      }
    }
  }

  // SPEC 4.26: a move refused (or not answered in time) is still shown while its time is to come.
  const { data: refused } = await supabase
    .from('appointments')
    .select('id, starts_at, employee_id, move_state, employees(name)')
    .eq('business_id', businessId)
    .in('client_id', ids)
    .in('move_state', ['refused', 'auto_refused', 'expired'])
    .gt('starts_at', new Date(now).toISOString())
    .lt('starts_at', new Date(now + 7 * DAY_MS).toISOString())
    .limit(2)

  const moveOf = (s: string | null): 'requested' | 'accepted' | 'refused' | null =>
    s === 'requested' ? 'requested' : s === 'accepted' || s === 'auto_accepted' ? 'accepted' : s ? 'refused' : null
  const appointments = [...(appts ?? []), ...(refused ?? [])].map((a) => {
    const emp = a.employees as { name: string } | { name: string }[] | null
    const barber = Array.isArray(emp) ? emp[0]?.name : emp?.name
    return { startsAt: a.starts_at as string, barber: barber ?? null, delay: delays.get(a.id) ?? null, queue: queues.get(a.id) ?? null, move: moveOf(a.move_state) }
  }).sort((x, y) => x.startsAt.localeCompare(y.startsAt))
  return NextResponse.json({ appointments }, { headers: { 'Cache-Control': 'no-store' } })
}
