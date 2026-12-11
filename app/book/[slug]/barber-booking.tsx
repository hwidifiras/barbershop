'use client'

// Public booking page for barbershop mode (docs/barbershop-mode/SPEC.md sections 4.9 and 4.12).
// Reuses the existing booking backend: get_booked_slots RPC for availability and POST /api/book for
// the atomic reservation. Price, duration and rules are re-computed by the server; the totals shown
// here are display only (lib/barbershop-cart.ts is shared by both).

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CalendarPlus, Check, Clock, Loader2, MapPin, MessageCircle, Phone } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils'
import { buildGCalUrl } from '@/lib/gcal'
import { computeEffectiveHours, type DayHours } from '@/lib/booking-availability'
import { computeBarberSlots, groupByDayPart, minutesInTimezone, unionSlots, type BookedRange, shownPart, partsWithSlots, type DayPart } from '@/lib/barbershop-slots'
import {
  addOnsFor, includedIdsOf, isOfferValidOn, offerBarberIds, pickBarberFor, previewSelection, startingServices, toggleAddOn,
  type CartOffer, type CartService,
} from '@/lib/barbershop-cart'
import { fr, fmt } from '@/lib/barbershop-fr'
import { BRAND, MAKER, WHATSAPP_PHONE, makerWhatsAppLink } from '@/lib/brand'
import { bookingWindow, DAYS_AHEAD } from '@/lib/barbershop-booking-window'
import { bricolage, dmSans } from '@/lib/landing-fonts'
import styles from './barber-booking.module.css'
import { ExistingAppointmentHint, ExistingAppointmentLookup } from './my-appointments'
import { ShopFloor, type FloorBarber } from './queue-strip'
import { slotDelayMin, type Checkpoint } from '@/lib/barbershop-delay'
import { zonedDateTime } from '@/lib/barbershop-today'
import { gridSlots, type GridBusy } from '@/lib/barbershop-grid'
import type { Rhythm } from '@/lib/barbershop-rhythm'
import { groupByCategory } from '@/lib/barbershop-categories'
import { poseOf, visitPose, type VisitPose } from '@/lib/barbershop-pose'

const NO_RHYTHMS: Record<string, Rhythm> = {}

type Service = CartService & { description: string | null; category: string | null; category_key?: string | null; pose_after_min?: number | null; pose_min?: number | null }
interface Barber { id: string; name: string; avatar_url: string | null }
interface Business {
  id: string; name: string; currency: string; slug: string; timezone: string | null
  address: string | null; phone: string | null; logo_url: string | null
}

interface Props {
  business: Business
  services: Service[]
  offers: CartOffer[]
  barbers: Barber[]
  workingHours: DayHours[]
  accent: string
  initialBarberId?: string | null
  /** SPEC 4.27: pre-selected barber ('' = Premier disponible); a link with ?b= wins. */
  defaultBarberId?: string
  initialServiceId?: string | null
  /** SPEC 4.17: public "En ce moment au salon" (null when the shop switch is off). */
  floor?: { barbers: FloorBarber[]; updatedAt: string } | null
  /** SPEC 4.19: today's "barber free again" checkpoints per barber (null when the delay switch is off). */
  slotDelays?: { ymd: string; byBarber: Record<string, Checkpoint[] | null> } | null
  /** SPEC 4.21: online times on the hourly grid (+ x:45 for 15-min visits, soin overflow). */
  fixedSlots?: boolean
  /** Grid rhythm per barber id (SPEC 4.30); a missing barber uses the default rhythm. */
  rhythms?: Record<string, Rhythm>
  /** SPEC 4.31: show Matin / Après-midi / Soir as tabs (one part at a time). Off by default. */
  timeTabs?: boolean
  /** SPEC 4.25: online booking opens on this date (YYYY-MM-DD); earlier days are not offered. */
  opensOn?: string | null
}

type Step = 'pick' | 'extras' | 'time' | 'contact' | 'done'
type PerBarber = Record<string, string[]>
const CONTACT_KEY = 'barbershop_contact_v1'
const L = fr.booking

// ── date helpers (all in the business timezone) ─────────────────────────────

function todayIn(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
function dowOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}
function utcDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
const frDate = (ymd: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { ...opts, timeZone: 'UTC' }).format(utcDate(ymd))

export function BarberBooking({ business, services, offers, barbers, workingHours, accent, initialBarberId, defaultBarberId = '', initialServiceId, floor, slotDelays = null, fixedSlots = false, rhythms = NO_RHYTHMS, opensOn = null, timeTabs = false }: Props) {
  const supabase = createClient()
  const router = useRouter()
  const tz = business.timezone ?? 'UTC'
  const hours = computeEffectiveHours(workingHours)
  const today = todayIn(tz)
  const notOpenYet = !!opensOn && opensOn > today
  const firstDay = bookingWindow(today, opensOn).first
  const dates = Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(firstDay, i))
  const isOpenOn = (ymd: string) => hours.find((h) => h.day_of_week === dowOf(ymd))?.is_open ?? false
  const money = (n: number) => formatCurrency(n, business.currency, 'fr-FR')

  const allBarberIds = barbers.map((b) => b.id)
  const svcMap = new Map(services.map((s) => [s.id, s]))

  const validBarber = barbers.some((b) => b.id === initialBarberId) ? (initialBarberId as string)
    : barbers.length > 1 && barbers.some((b) => b.id === defaultBarberId) ? defaultBarberId : ''
  const [barberId, setBarberId] = useState<string>(validBarber)
  const [service, setService] = useState<Service | null>(null)
  const [extras, setExtras] = useState<string[]>([])
  const [offer, setOffer] = useState<CartOffer | null>(null)
  const [step, setStep] = useState<Step>('pick')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [pickedPart, setPickedPart] = useState<DayPart | null>(null) // SPEC 4.31 tab the client chose
  const [slots, setSlots] = useState<string[]>([])
  const [next, setNext] = useState<{ date: string; time: string; slots: string[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [contact, setContact] = useState({ name: '', phone: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const req = useRef(0)
  const perBarberByDate = useRef<Record<string, PerBarber>>({})
  const [dayBarbers, setDayBarbers] = useState<PerBarber>({}) // free slots per barber for the shown date
  // Set when the server refused a time because of the hours: recompute that day once fresh hours arrive.
  const refreshAfterHours = useRef<string | null>(null)

  const barber = barbers.find((b) => b.id === barberId) ?? null
  const selection = previewSelection({
    service, offer, services,
    extras: extras.map((id) => svcMap.get(id)).filter((s): s is Service => !!s),
  })
  // SPEC 4.41: where the pose sits in a visit (the barber is free then). Shop rules only; /api/book re-checks.
  const poseFor = (lines: { service_id: string; duration_min: number }[]): VisitPose | null => {
    const r = visitPose(lines, svcMap)
    return r.ok ? r.pose : null
  }
  const selectionPose = poseFor(selection.lines)
  // Supplements that can be added to the current choice, and those it already covers ("Inclus").
  const addOns = addOnsFor({ offer, services, service }) as Service[]
  const includedSet = includedIdsOf({ service, offer, services })
  const hasExtrasStep = !!service && (offer ? true : service.kind === 'main') && addOns.length > 0

  // Barbers who may take the current choice ("first available" is limited for restricted offers).
  const candidatesFor = useCallback((bId: string, o: CartOffer | null): (string | null)[] => {
    if (bId) return [bId]
    if (barbers.length === 0) return [null]
    return o ? offerBarberIds(o, allBarberIds) : allBarberIds
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barbers])

  const slotsFor = useCallback(async (ymd: string, durationMin: number, ids: (string | null)[], pose: VisitPose | null = null): Promise<{ slots: string[]; perBarber: PerBarber }> => {
    const dayHours = hours.find((h) => h.day_of_week === dowOf(ymd))
    if (!dayHours?.is_open) return { slots: [], perBarber: {} }
    const perBarber: PerBarber = {}
    const nowMinutes = ymd === today ? minutesInTimezone(new Date().toISOString(), tz) : undefined
    const lists = await Promise.all(ids.map(async (id) => {
      // Fixed hourly slots (SPEC 4.21): grid rules, with overflowing visits holding only their own hour.
      if (fixedSlots && id && dayHours.open_time && dayHours.close_time) {
        let busy: GridBusy[] = []
        try {
          const { data } = await supabase.rpc('get_booked_slots_grid', { p_business_id: business.id, p_date: ymd, p_employee_id: id })
          busy = (data ?? []).map((r) => ({ start: minutesInTimezone(r.starts_at, tz), end: minutesInTimezone(r.ends_at, tz) || 24 * 60, overflows: !!r.overflows }))
        } catch { /* treat as free; the server re-checks on submit */ }
        const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
        const list = gridSlots({
          open: toMin(dayHours.open_time), close: toMin(dayHours.close_time),
          breakStart: dayHours.break_start ? toMin(dayHours.break_start) : null, breakEnd: dayHours.break_end ? toMin(dayHours.break_end) : null,
        }, busy, durationMin, { nowMinutes, rhythm: rhythms[id], pose })
        perBarber[id] = list
        return list
      }
      let booked: BookedRange[] = []
      try {
        const { data } = await supabase.rpc('get_booked_slots', { p_business_id: business.id, p_date: ymd, p_employee_id: id })
        booked = (data ?? []) as BookedRange[]
      } catch { /* treat as free; the server re-checks atomically on submit */ }
      const list = computeBarberSlots({
        dayHours, durationMin, booked, timezone: tz,
        nowMinutes, pose,
      })
      if (id) perBarber[id] = list
      return list
    }))
    return { slots: unionSlots(lists), perBarber }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [business.id, tz, today, workingHours, fixedSlots, rhythms])

  // Entering the time step: jump to the first date that has a free slot (saves taps).
  const beginTime = useCallback(async (durationMin: number, bId: string, o: CartOffer | null, pose: VisitPose | null = null) => {
    const my = ++req.current
    setStep('time'); setError(null); setTime(''); setSlots([]); setNext(null); setLoading(true)
    const ids = candidatesFor(bId, o)
    const usable = (d: string) => isOpenOn(d) && (!o || isOfferValidOn(o, d))
    let found: { date: string; slots: string[] } | null = null
    for (const d of dates) {
      if (!usable(d)) continue
      const r = await slotsFor(d, durationMin, ids, pose)
      if (my !== req.current) return
      perBarberByDate.current[d] = r.perBarber
      if (r.slots.length) { found = { date: d, slots: r.slots }; break }
    }
    if (my !== req.current) return
    if (found) {
      setDate(found.date); setSlots(found.slots); setDayBarbers(perBarberByDate.current[found.date] ?? {})
      setNext({ date: found.date, time: found.slots[0], slots: found.slots })
    } else {
      setDate(dates.find(usable) ?? dates[0]); setSlots([])
    }
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slotsFor, candidatesFor])

  async function pickDate(d: string) {
    const my = ++req.current
    setDate(d); setTime(''); setSlots([]); setLoading(true); setError(null)
    const r = await slotsFor(d, selection.totalDuration, candidatesFor(barberId, offer), selectionPose)
    if (my !== req.current) return
    perBarberByDate.current[d] = r.perBarber
    setSlots(r.slots); setDayBarbers(r.perBarber); setLoading(false)
  }

  // Fresh hours from the server (after router.refresh): show that day's real free times again.
  useEffect(() => {
    const d = refreshAfterHours.current
    if (!d) return
    refreshAfterHours.current = null
    queueMicrotask(() => { void pickDate(d) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workingHours])

  /**
   * SPEC 4.19: how late a slot of today would start ("~+45 min"), and with which barber. With "N'importe
   * quel barbier", the free barber with the least delay. 0 when on time, another day, or switch off.
   */
  function slotDelay(d: string, t: string): { min: number; barberId: string | null } {
    if (!slotDelays || d !== slotDelays.ymd) return { min: 0, barberId: null }
    const [h, m] = t.split(':').map(Number)
    const ms = zonedDateTime(d, h * 60 + m, tz).getTime()
    const ids = barberId ? [barberId] : Object.entries(dayBarbers).filter(([, list]) => list.includes(t)).map(([id]) => id)
    let best: { min: number; barberId: string | null } | null = null
    for (const id of ids) {
      const min = slotDelayMin(slotDelays.byBarber[id] ?? null, ms)
      if (!best || min < best.min) best = { min, barberId: id }
    }
    return best ?? { min: 0, barberId: null }
  }
  const timeDelay = date && time ? slotDelay(date, time) : { min: 0, barberId: null }
  const startsAround = (t: string, min: number) => {
    const [h, m] = t.split(':').map(Number)
    const total = h * 60 + m + min
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }

  function chooseService(s: Service, bId = barberId) {
    setOffer(null); setService(s); setExtras([]); setError(null)
    if (s.kind === 'main' && addOnsFor({ offer: null, services, service: s }).length > 0) setStep('extras')
    else void beginTime(s.duration_min, bId, null, poseFor([{ service_id: s.id, duration_min: s.duration_min }]))
  }

  function chooseOffer(o: CartOffer) {
    const first = svcMap.get(o.service_ids[0]) ?? null
    const duration = o.service_ids.reduce((t, id) => t + (svcMap.get(id)?.duration_min ?? 0), 0)
    setOffer(o); setService(first); setExtras([]); setError(null)
    if (addOnsFor({ offer: o, services }).length > 0) setStep('extras')
    else void beginTime(duration, barberId, o, poseFor(o.service_ids.map((id) => ({ service_id: id, duration_min: svcMap.get(id)?.duration_min ?? 0 }))))
  }

  function toggleExtra(id: string) {
    // SPEC 4.41: one pose per visit. Picking a pose extra drops another pose extra (like a single-choice group).
    const picked = svcMap.get(id)
    setExtras((e) => toggleAddOn(picked && poseOf(picked) && !e.includes(id) ? e.filter((x) => { const o = svcMap.get(x); return !(o && poseOf(o)) }) : e, id, services, includedSet))
  }

  // Prefill a returning client; honour ?b= and ?s= deep links.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONTACT_KEY)
      if (raw) {
        const c = JSON.parse(raw)
        if (c && typeof c.name === 'string' && typeof c.phone === 'string') setContact({ name: c.name, phone: c.phone })
      }
    } catch { /* storage unavailable (private mode / in-app browser): ignore */ }
    const svc = startingServices(services).find((s) => s.id === initialServiceId) as Service | undefined
    if (svc) chooseService(svc, validBarber)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [step])

  // SPEC 4.26: a coming visit within 7 days → the client may only ask to move it.
  const [moveAsk, setMoveAsk] = useState<{ id: string; startsAt: string; barber: string | null } | null>(null)
  const [moveRequested, setMoveRequested] = useState<string | null>(null) // old visit's start, once asked
  const visitLabel = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  async function submit(moveOf: string | null = null) {
    if (!service || !date || !time) return
    const name = contact.name.trim()
    const phone = contact.phone.trim()
    if (!name) { setError(L.errorName); return }
    if (!/^[\d\s+\-().]{7,}$/.test(phone)) { setError(L.errorPhone); return }

    // "First available" with an offer limited to some barbers: name the barber ourselves so the
    // booking cannot land on someone the offer does not cover.
    let employeeId: string | null = barberId || null
    const restricted = !!offer && !!offer.barber_ids && offer.barber_ids.length > 0
    // Fixed slots (SPEC 4.21): the grid was checked per barber, so book the barber it was checked for.
    if (!employeeId && fixedSlots && !restricted) {
      employeeId = pickBarberFor(time, perBarberByDate.current[date] ?? {}, allBarberIds)
      if (!employeeId) { setError(L.errorSlotTaken); setStep('time'); setTime(''); void pickDate(date); return }
    }
    if (!employeeId && restricted) {
      employeeId = pickBarberFor(time, perBarberByDate.current[date] ?? {}, offerBarberIds(offer!, allBarberIds))
      if (!employeeId) { setError(L.errorSlotTaken); setStep('time'); setTime(''); void pickDate(date); return }
    }

    // SPEC 4.19: "N'importe quel barbier" while someone runs late today: book the least-delayed free barber.
    if (!employeeId && timeDelay.barberId && slotDelays?.ymd === date) {
      const [h, m] = time.split(':').map(Number)
      const ms = zonedDateTime(date, h * 60 + m, tz).getTime()
      const someoneLate = Object.entries(dayBarbers)
        .some(([id, list]) => list.includes(time) && slotDelayMin(slotDelays.byBarber[id] ?? null, ms) > 0)
      if (someoneLate) employeeId = timeDelay.barberId
    }

    setSaving(true); setError(null)
    try {
      const res = await fetch('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: business.id, serviceId: service.id, employeeId,
          extraServiceIds: extras, offerId: offer?.id ?? null,
          date, time, name, phone, email: null, moveOf,
        }),
      })
      if (res.status === 409) {
        const body = await res.json().catch(() => null)
        setSaving(false)
        if (body?.error === 'no_staff_available') { setError(L.errorNoStaff); return }
        // Audit fix 4: the chosen barber was removed or deactivated while the page was open.
        if (body?.error === 'barber_unavailable') { setError(L.errorBarberGone); reset(); router.refresh(); return }
        // SPEC 4.30: the shop's rhythm changed while the page was open: reload its rules, then pick again.
        if (body?.error === 'grid_changed') { setError(L.errorGridChanged); reset(); router.refresh(); return }
        const shopCall = business.phone ? fmt(L.weekCall, { phone: business.phone }) : ''
        if (body?.error === 'existing_appointment' && body.existing) { setMoveAsk(body.existing); return }
        if (body?.error === 'move_pending') { setError(`${L.weekPending} ${shopCall}`.trim()); return }
        if (body?.error === 'move_too_late') { setError(`${L.weekTooLate} ${shopCall}`.trim()); return }
        if (body?.error === 'same_service_recently') {
          setError(`${fmt(L.weekSameService, { date: visitLabel(body.existing?.startsAt ?? '') })} ${shopCall}`.trim()); return
        }
        setError(L.errorSlotTaken); setStep('time'); setTime('')
        void pickDate(date)
        return
      }
      if (res.status === 422 || res.status === 404) {
        const body = await res.json().catch(() => null)
        setSaving(false)
        const code = body?.error as string | undefined
        // SPEC 4.29: the chosen time has passed (page left open) or is beyond the offered days: pick again.
        if (code === 'outside_booking_window') {
          setError(L.errorTimePassed); setStep('time'); setTime('')
          void pickDate(body?.reason === 'past' ? date : today)
          return
        }
        setError(
          code === 'offer_not_valid_on_date' ? L.errorOfferInvalidDate
            : code === 'offer_unavailable' || code === 'offer_barber_not_allowed' ? L.errorOfferUnavailable
              : code === 'supplement_included' ? L.errorAddOnIncluded
                : code === 'supplement_conflict' ? L.errorAddOnConflict
                  : L.errorServiceUnavailable,
        )
        if (code === 'offer_not_valid_on_date') { setStep('time'); setTime('') }
        else if (code === 'supplement_included' || code === 'supplement_conflict') { setExtras([]); setStep('extras') }
        else { reset() }
        return
      }
      // The shop changed its hours while this page was open (or the day is closed): say so, reload the
      // page's hours from the server and show the up-to-date times for the same day.
      if (res.status === 400) {
        const body = await res.json().catch(() => null)
        if (body?.error === 'outside_availability') {
          setSaving(false)
          setError(body?.reason === 'closed' ? L.errorDayClosed : L.errorHoursChanged)
          setStep('time'); setTime(''); setSlots([])
          refreshAfterHours.current = date
          router.refresh()
          return
        }
        throw new Error('400')
      }
      if (res.status === 429) {
        setSaving(false)
        const body = await res.json().catch(() => null)
        if (body?.error === 'too_many_bookings') {
          const shopCall = business.phone ? fmt(L.weekCall, { phone: business.phone }) : ''
          setError(`${L.errorTooMany} ${shopCall}`.trim()); return
        }
        setError(L.errorRateLimit); return
      }
      if (res.status === 403) { setSaving(false); setError(L.errorClosedOnline); return }
      if (!res.ok) throw new Error(String(res.status))
      try { localStorage.setItem(CONTACT_KEY, JSON.stringify({ name, phone })) } catch { /* ignore */ }
      const ok = await res.json().catch(() => null)
      setMoveRequested(ok?.moveRequested && moveAsk ? moveAsk.startsAt : null)
      setMoveAsk(null)
      setSaving(false); setStep('done')
    } catch {
      setSaving(false); setError(L.errorGeneric)
    }
  }

  function reset() {
    ++req.current
    setService(null); setExtras([]); setOffer(null); setStep('pick'); setDate(''); setTime(''); setSlots([]); setNext(null)
    setMoveAsk(null); setMoveRequested(null)
  }

  // ── derived view data ─────────────────────────────────────────────────────

  const visibleOffers = offers.filter((o) =>
    o.service_ids.length > 0 && o.service_ids.every((id) => svcMap.has(id)) &&
    dates.some((d) => isOpenOn(d) && isOfferValidOn(o, d)) &&
    (barberId ? offerBarberIds(o, allBarberIds).includes(barberId) : barbers.length === 0 || offerBarberIds(o, allBarberIds).length > 0),
  )
  // SPEC 4.39: fixed categories in a fixed order; services not converted yet keep their typed group.
  const groups = groupByCategory(startingServices(services) as Service[])
  const multipleGroups = groups.length > 1
  const dayLabel = (d: string) =>
    d === today ? L.today : d === addDays(today, 1) ? L.tomorrow : frDate(d, { weekday: 'long', day: 'numeric', month: 'long' })
  const whenLabel = date && time ? `${frDate(date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${time}` : ''
  const parts = groupByDayPart(slots)
  const tabs = timeTabs ? partsWithSlots(parts) : []
  const tab = timeTabs ? shownPart(parts, pickedPart, time) : null
  const phoneDigits = (business.phone ?? '').replace(/[^\d+]/g, '')
  const canWhatsapp = /^(\+|00)\d{8,}$/.test(phoneDigits)
  const hasDiscount = selection.listTotal > selection.totalPrice

  // Supplements screen layout: independent ones first, then each single-choice group.
  const addOnBlocks: { group: string | null; items: Service[] }[] = []
  // SPEC 4.41: a main choice that already has a pose does not offer another pose extra.
  const mainHasPose = !!poseFor((offer ? offer.service_ids : service ? [service.id] : []).map((id) => ({ service_id: id, duration_min: svcMap.get(id)?.duration_min ?? 0 })))
  const independent = addOns.filter((a) => !a.exclusive_group && !(mainHasPose && poseOf(a)))
  if (independent.length) addOnBlocks.push({ group: null, items: independent })
  for (const g of Array.from(new Set(addOns.map((a) => a.exclusive_group).filter((g): g is string => !!g)))) {
    const items = addOns.filter((a) => a.exclusive_group === g && !(mainHasPose && poseOf(a)))
    if (items.length) addOnBlocks.push({ group: g, items })
  }
  const extrasTotal = extras.reduce((t, id) => t + Number(svcMap.get(id)?.price ?? 0), 0)

  const priceView = (
    <span className={styles.rowPrice}>
      {hasDiscount && <span className={`${styles.strike} ${styles.num}`}>{money(selection.listTotal)}</span>}
      <span className={styles.num}>{money(selection.totalPrice)}</span>
    </span>
  )
  const includesText = (s: Service) => {
    const names = (s.includes ?? []).map((id) => svcMap.get(id)?.name).filter((n): n is string => !!n)
    return names.length ? fmt(L.includesLine, { names: names.join(', ') }) : ''
  }
  const periodText = (o: CartOffer) =>
    o.valid_to ? fmt(L.offerUntil, { date: frDate(o.valid_to, { day: 'numeric', month: 'long' }) })
      : o.valid_from && o.valid_from > today ? fmt(L.offerFrom, { date: frDate(o.valid_from, { day: 'numeric', month: 'long' }) }) : ''

  const summaryRows = (
    <div className={styles.summary}>
      <div className={styles.row}><span>{L.barber}</span><span>{barber ? barber.name : L.anyBarber}</span></div>
      <div className={styles.row}>
        <span>{offer ? L.offerBadge : L.servicesLabel}</span>
        <span>{offer ? offer.name : selection.lines.map((l) => l.name).join(' + ')}</span>
      </div>
      {offer && <div className={styles.row}><span>{L.servicesLabel}</span><span>{selection.lines.map((l) => l.name).join(' + ')}</span></div>}
      <div className={styles.row}><span>{L.when}</span><span className={styles.num}>{whenLabel}</span></div>
      {timeDelay.min > 0 && step !== 'done' && (
        <div className={styles.row}><span>{L.slotLateRow}</span><span className={styles.num}>{fmt(L.slotLateRowValue, { n: timeDelay.min, time: startsAround(time, timeDelay.min) })}</span></div>
      )}
      <div className={styles.row}><span>{L.price}</span>{priceView}</div>
    </div>
  )

  const rootStyle = { '--accent': accent } as React.CSSProperties

  return (
    <div className={`${styles.root} ${bricolage.variable} ${dmSans.variable}`} style={rootStyle}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          {business.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={business.logo_url} alt="" className={styles.logo} />
          ) : (
            <div className={`${styles.logoFallback} ${styles.display}`}>{business.name.trim()[0]?.toUpperCase()}</div>
          )}
          <div style={{ minWidth: 0 }}>
            <div className={`${styles.shopName} ${styles.display}`}>{business.name}</div>
            <div className={styles.tagline}>{L.headerTagline}</div>
          </div>
        </div>
      </header>

      <ExistingAppointmentLookup businessId={business.id} timezone={tz} />

      <main className={styles.main}>
        {error && <div className={styles.error} role="alert">{error}</div>}

        {/* ── Screen 1: barber + offers + service ────────────────────── */}
        {step === 'pick' && (
          <>
            {notOpenYet && (
              <div role="status" style={{ border: `2px solid ${accent}`, borderRadius: 12, padding: '12px 14px', marginBottom: 16, fontWeight: 600, lineHeight: 1.4 }}>
                {fmt(L.opensOn, { date: frDate(firstDay, { weekday: 'long', day: 'numeric', month: 'long' }) })}
              </div>
            )}
            {floor && <ShopFloor barbers={floor.barbers} updatedAt={floor.updatedAt} />}
            {barbers.length > 1 && (
              <>
                <h2 className={`${styles.h2} ${styles.display}`}>{L.chooseBarber}</h2>
                <div className={styles.barbers} role="group" aria-label={L.chooseBarber}>
                  <button className={styles.barber} aria-pressed={barberId === ''} onClick={() => setBarberId('')}>
                    <span className={styles.avatar}>✂</span>
                    <span className={styles.barberName}>{L.anyBarber}</span>
                    <span className={styles.barberSub}>{L.anyBarberHint}</span>
                  </button>
                  {barbers.map((b) => (
                    <button key={b.id} className={styles.barber} aria-pressed={barberId === b.id} onClick={() => setBarberId(b.id)}>
                      {b.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={b.avatar_url} alt="" className={styles.avatar} />
                      ) : (
                        <span className={styles.avatar}>{b.name.trim()[0]?.toUpperCase()}</span>
                      )}
                      <span className={styles.barberName}>{b.name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {visibleOffers.length > 0 && (
              <>
                <h2 className={`${styles.h2} ${styles.display}`}>{L.offersTitle}</h2>
                {visibleOffers.map((o) => {
                  const included = o.service_ids.map((id) => svcMap.get(id)).filter((s): s is Service => !!s)
                  const list = included.reduce((t, s) => t + Number(s.price), 0)
                  return (
                    <button key={o.id} className={styles.offer} onClick={() => chooseOffer(o)}>
                      <span className={styles.offerTop}>
                        <span className={`${styles.offerName} ${styles.display}`}>{o.name}</span>
                        <span className={styles.pill}>{L.offerBadge}</span>
                      </span>
                      <span className={styles.offerIncludes}>
                        {included.map((s) => s.name).join(' + ')} · {fmt(L.minutes, { n: included.reduce((t, s) => t + s.duration_min, 0) })}
                      </span>
                      <span className={styles.offerPrices}>
                        {list > o.price && <span className={`${styles.strike} ${styles.num}`}>{money(list)}</span>}
                        <span className={`${styles.offerPrice} ${styles.num}`}>{money(o.price)}</span>
                      </span>
                      {periodText(o) && <span className={styles.offerUntil}>{periodText(o)}</span>}
                    </button>
                  )
                })}
              </>
            )}

            <h2 className={`${styles.h2} ${styles.display}`}>{L.chooseService}</h2>
            {groups.map((g) => (
              <div key={g.key ? `k:${g.key}` : `t:${g.title ?? ''}`}>
                {multipleGroups && <h3 className={styles.h3}>{g.title ?? L.otherCategory}</h3>}
                {g.items.map((s) => (
                  <button key={s.id} className={styles.service} onClick={() => chooseService(s)}>
                    <span>
                      <div className={styles.serviceName}>{s.name}</div>
                      <div className={`${styles.serviceMeta} ${styles.num}`}>
                        {fmt(L.minutes, { n: s.duration_min })}{poseOf(s) ? ` ${fmt(L.poseNote, { n: poseOf(s)!.len })}` : ''}{s.description ? ` · ${s.description}` : ''}
                      </div>
                      {includesText(s) && <div className={styles.includes}>{includesText(s)}</div>}
                    </span>
                    <span className={`${styles.price} ${styles.num}`}>{money(Number(s.price))}</span>
                  </button>
                ))}
              </div>
            ))}
          </>
        )}

        {/* ── Optional supplements ───────────────────────────────────── */}
        {step === 'extras' && service && (
          <>
            <button className={styles.back} onClick={() => { setError(null); setStep('pick') }}>
              <ArrowLeft size={16} /> {L.back}
            </button>
            <h2 className={`${styles.h2} ${styles.display}`} style={{ marginTop: 4 }}>{L.addOnTitle}</h2>
            <p className={styles.muted} style={{ marginTop: 0 }}>{L.addOnHint}</p>
            <div style={{ marginTop: 14 }}>
              {addOnBlocks.map((blk) => (
                <div key={blk.group ?? '_'}>
                  {blk.group && <h3 className={styles.h3}>{fmt(L.singleChoiceGroup, { group: blk.group })}</h3>}
                  {blk.items.map((a) => {
                    const isIncluded = includedSet.has(a.id)
                    const on = extras.includes(a.id)
                    return (
                      <button key={a.id} className={styles.addon} aria-pressed={on} disabled={isIncluded}
                        data-included={isIncluded ? 'true' : undefined} onClick={() => toggleExtra(a.id)}>
                        <span className={styles.box}>{(on || isIncluded) && <Check size={16} strokeWidth={3} />}</span>
                        <span className={styles.addonBody}>
                          <div className={styles.serviceName}>{a.name}</div>
                          {(!isIncluded || a.description) && (
                            <div className={`${styles.serviceMeta} ${styles.num}`}>
                              {isIncluded ? a.description : `${fmt(L.plusMinutes, { n: a.duration_min })}${poseOf(a) ? ` ${fmt(L.poseNote, { n: poseOf(a)!.len })}` : ''}${a.description ? ` · ${a.description}` : ''}`}
                            </div>
                          )}
                        </span>
                        <span className={`${styles.price} ${styles.num}`}>{isIncluded ? L.included : `+${money(Number(a.price))}`}</span>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
            <div className={styles.totalLine}>
              <span className={styles.muted}>{(offer ? offer.name : service.name)}{extras.length ? ` + ${fmt(L.extrasCount, { n: extras.length })}` : ''} · {fmt(L.minutes, { n: selection.totalDuration })}</span>
              <b className={styles.num}>{money(selection.totalPrice)}</b>
            </div>
            <div className={styles.cta}>
              <div className={styles.ctaInner}>
                <button className={styles.btn} onClick={() => void beginTime(selection.totalDuration, barberId, offer, selectionPose)}>
                  {extras.length ? fmt(L.addOnContinue, { price: money(extrasTotal) }) : L.addOnSkip}
                </button>
              </div>
            </div>
          </>
        )}

        {/* ── Screen 2: date + time ──────────────────────────────────── */}
        {step === 'time' && service && (
          <>
            <button className={styles.back} onClick={() => { ++req.current; setStep(hasExtrasStep ? 'extras' : 'pick'); setError(null) }}>
              <ArrowLeft size={16} /> {L.back}
            </button>
            <h2 className={`${styles.h2} ${styles.display}`} style={{ marginTop: 4 }}>{L.chooseTime}</h2>
            <div className={styles.muted}>
              {offer ? offer.name : selection.summary} · {fmt(L.minutes, { n: selection.totalDuration })}{selectionPose ? ` ${fmt(L.poseNote, { n: selectionPose.len })}` : ''}{barber ? ` · ${barber.name}` : ''}
            </div>

            <div className={styles.dates} role="group" style={{ marginTop: 14 }}>
              {dates.map((d) => {
                const usable = isOpenOn(d) && (!offer || isOfferValidOn(offer, d))
                return (
                  <button key={d} className={styles.date} aria-pressed={date === d} disabled={!usable} onClick={() => void pickDate(d)} aria-label={dayLabel(d)}>
                    <span className={styles.dow}>{frDate(d, { weekday: 'short' }).replace('.', '')}</span>
                    <span className={`${styles.dom} ${styles.display} ${styles.num}`}>{Number(d.slice(8))}</span>
                  </button>
                )
              })}
            </div>

            {loading && (
              <p className={styles.muted} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
                <Loader2 size={16} className="animate-spin" /> {L.loadingSlots}
              </p>
            )}

            {!loading && next && !time && (
              <button className={styles.next} onClick={() => { setDate(next.date); setSlots(next.slots); setDayBarbers(perBarberByDate.current[next.date] ?? {}); setTime(next.time); setPickedPart(null) }}>
                {L.nextAvailable} : <b>{dayLabel(next.date)} · {next.time}</b>
              </button>
            )}

            {!loading && slots.length === 0 && <p className={styles.muted} style={{ marginTop: 16 }}>{L.noSlots}</p>}

            {!loading && timeTabs && tabs.length > 1 && (
              <div className={styles.partTabs} role="tablist" aria-label={L.chooseTime}>
                {tabs.map((p) => (
                  <button key={p} type="button" role="tab" aria-selected={tab === p} className={styles.partTab}
                    onClick={() => setPickedPart(p)}>
                    {L[p]} <span className={styles.partCount}>{parts[p].length}</span>
                  </button>
                ))}
              </div>
            )}

            {!loading && (['morning', 'afternoon', 'evening'] as const).filter((part) => !timeTabs || part === tab).map((part) =>
              parts[part].length ? (
                <div key={part}>
                  {!timeTabs && <h3 className={styles.h3}>{L[part]}</h3>}
                  <div className={styles.slots}>
                    {parts[part].map((s) => {
                      const late = slotDelay(date, s).min
                      return (
                        <button key={s} className={`${styles.slot} ${styles.num}`} aria-pressed={time === s} onClick={() => setTime(s)}
                          aria-label={late ? fmt(L.slotLateAria, { time: s, n: late }) : s}>
                          {s}
                          {late > 0 && <span className={styles.slotLate}>~+{late} min</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null,
            )}

            {timeDelay.min > 0 && (
              <div className={styles.apptDelay} role="status" style={{ marginTop: 14 }}>
                <Clock size={16} aria-hidden />
                <span>{fmt(L.slotLate, { n: timeDelay.min, time: startsAround(time, timeDelay.min) })}</span>
              </div>
            )}

            <div className={styles.cta}>
              <div className={styles.ctaInner}>
                <button className={styles.btn} disabled={!time} onClick={() => { setError(null); setStep('contact') }}>{L.continue}</button>
              </div>
            </div>
          </>
        )}

        {/* ── Screen 3: details + confirm ────────────────────────────── */}
        {step === 'contact' && service && (
          <>
            <button className={styles.back} onClick={() => { setError(null); setStep('time') }}>
              <ArrowLeft size={16} /> {L.back}
            </button>
            <h2 className={`${styles.h2} ${styles.display}`} style={{ marginTop: 4 }}>{L.yourDetails}</h2>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="bb-name">{L.name}</label>
              <input id="bb-name" className={styles.input} type="text" autoComplete="given-name" placeholder={L.namePlaceholder}
                value={contact.name} onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))} />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="bb-phone">{L.phone}</label>
              <input id="bb-phone" className={styles.input} type="tel" inputMode="tel" autoComplete="tel" placeholder={L.phonePlaceholder}
                value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} />
              <div className={styles.hint}>{L.phoneHint}</div>
            </div>
            <ExistingAppointmentHint businessId={business.id} phone={contact.phone} timezone={tz} />

            <h3 className={styles.h3}>{L.summary}</h3>
            {summaryRows}
            <p className={styles.muted}>{L.payAtShop}</p>

            <div className={styles.cta}>
              <div className={styles.ctaInner}>
                <button className={styles.btn} disabled={saving} onClick={() => void submit()}>
                  {saving ? <><Loader2 size={18} className="animate-spin" /> {L.confirming}</> : L.confirm}
                </button>
              </div>
            </div>
          </>
        )}

        {/* ── Confirmation ───────────────────────────────────────────── */}
        {step === 'done' && service && (
          <div className={styles.done}>
            <div className={styles.check}><Check size={36} strokeWidth={3} /></div>
            <h2 className={`${styles.h2} ${styles.display}`} style={{ marginTop: 0 }}>{moveRequested ? L.moveDoneTitle : L.doneTitle}</h2>
            <p className={styles.muted}>{moveRequested ? fmt(L.moveDoneSubtitle, { date: visitLabel(moveRequested) }) : L.doneSubtitle}</p>
            <div style={{ textAlign: 'left' }}>{summaryRows}</div>
            <p className={styles.muted}>{L.payAtShop}</p>
            <div className={styles.actions}>
              {!moveRequested && <a className={styles.btn} target="_blank" rel="noopener noreferrer"
                href={buildGCalUrl({ businessName: business.name, serviceName: selection.summary, employeeName: barber?.name, date, time, durationMin: selection.totalDuration, timezone: business.timezone, address: business.address })}>
                <CalendarPlus size={18} /> {L.addToCalendar}
              </a>}
              {business.address && (
                <a className={`${styles.btn} ${styles.btnGhost}`} target="_blank" rel="noopener noreferrer"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.address)}`}>
                  <MapPin size={18} /> {L.openMaps}
                </a>
              )}
              {phoneDigits && (
                <a className={`${styles.btn} ${styles.btnGhost}`} href={`tel:${phoneDigits}`}><Phone size={18} /> {L.callShop}</a>
              )}
              {canWhatsapp && (
                <a className={`${styles.btn} ${styles.btnGhost}`} target="_blank" rel="noopener noreferrer"
                  href={`https://wa.me/${phoneDigits.replace(/^\+|^00/, '')}`}>
                  <MessageCircle size={18} /> {L.whatsappShop}
                </a>
              )}
              <button className={styles.back} style={{ justifyContent: 'center' }} onClick={reset}>{L.bookAnother}</button>
            </div>
          </div>
        )}
      </main>

      {/* SPEC 4.26: one visit a week — the only choice is to ask the salon to move the coming visit. */}
      {moveAsk && (
        <div role="dialog" aria-modal="true" aria-labelledby="bb-move-title"
          style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div style={{ background: '#fff', color: '#111', width: '100%', maxWidth: 480, borderRadius: '16px 16px 0 0', padding: '20px 16px calc(20px + env(safe-area-inset-bottom))' }}>
            <h2 id="bb-move-title" className={styles.display} style={{ fontSize: 20, margin: '0 0 8px' }}>{L.moveTitle}</h2>
            <p style={{ margin: '0 0 6px', lineHeight: 1.45 }}>
              {fmt(L.moveExisting, { date: visitLabel(moveAsk.startsAt) })}{moveAsk.barber ? ` ${fmt(L.moveWith, { barber: moveAsk.barber })}` : ''}.
            </p>
            <p style={{ margin: '0 0 16px', lineHeight: 1.45, color: '#555', fontSize: 14 }}>{L.moveRule}</p>
            <div className={styles.actions}>
              <button className={styles.btn} disabled={saving} onClick={() => void submit(moveAsk.id)}>
                {saving ? <Loader2 size={18} className="animate-spin" /> : null} {fmt(L.moveAskButton, { date: date && time ? `${frDate(date, { weekday: 'long', day: 'numeric', month: 'long' })} ${time}` : '' })}
              </button>
              <button className={`${styles.btn} ${styles.btnGhost}`} disabled={saving} onClick={() => { setMoveAsk(null); reset() }}>{L.moveKeep}</button>
            </div>
          </div>
        </div>
      )}

      <footer className={styles.footer}>
        <div>{L.poweredBy} {BRAND} · {MAKER}</div>
        <a className={styles.footerLink} href={makerWhatsAppLink(business.name)} target="_blank" rel="noopener noreferrer">
          <span>{L.makerAsk}</span>
          <span className={styles.footerPhone}><MessageCircle size={14} aria-hidden /> {fmt(L.makerWhatsApp, { phone: WHATSAPP_PHONE })}</span>
        </a>
      </footer>
    </div>
  )
}
