'use client'

// "Today" screen for barbershop mode (docs/barbershop-mode/SPEC.md 4.2): the next client, the day's
// timeline, one-tap status buttons and a walk-in button. French only. Reuses the existing tables:
// status changes update `appointments`, and a walk-in is a normal appointment starting at the next
// free time (the database's slot allocation prevents double-booking).

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { findClientByPhone } from '@/lib/client-identity'
import { normalizePhone } from '@/lib/phone'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, ChevronDown, Copy, Loader2, Plus, X } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency, formatInBusinessTimezone } from '@/lib/utils'
import { computeEffectiveHours, type DayHours } from '@/lib/booking-availability'
import { minutesInTimezone } from '@/lib/barbershop-slots'
import { previewSelection, toggleAddOn, type CartService } from '@/lib/barbershop-cart'
import {
  countDoneRemaining, formatMinutes, isOverdue, nextFreeStart, pickNextAppointment, zonedDateTime, type MinuteRange,
} from '@/lib/barbershop-today'
import { fr, fmt } from '@/lib/barbershop-fr'
import { PostponeSheet } from '../booking/postpone-sheet'
import { RemindersCard } from './reminders-card'
import { WaListCard, type WaListRow } from '@/components/barbershop/wa-list-card'
import { PushBanner } from '@/components/settings/push-card'
import { FAB_POSITION } from '@/lib/barbershop-theme'
import type { ReminderAppt } from '@/lib/barbershop-reminders'
import { reminderUrl } from '@/lib/barbershop-reminders'
import { shortName } from '@/lib/barbershop-name'
import { absenceBusy, absencesOn, type TimeOff } from '@/lib/barbershop-absence'
import { DELAY_WHATSAPP_ENABLED, delayNotice, estimateDelays, needsEndTimeQuestion } from '@/lib/barbershop-delay'
import { poseColumns, splitBooked, visitPose } from '@/lib/barbershop-pose'
import { EndTimeSheet } from '@/components/barbershop/end-time-sheet'
import { ClosePopup } from '@/components/barbershop/close-popup'
import { ChargeSheet } from '@/components/barbershop/charge-sheet'

const T = fr.today

export interface TodayAppointment {
  id: string; starts_at: string; ends_at: string; status: string; closed_at?: string | null; price: number | null; recurring_id?: string | null
  pose_from?: string | null; pose_until?: string | null
  items_summary: string | null; notes: string | null; source: string | null
  employee_id: string | null; service_id: string | null; client_id: string | null
  clients: { id: string; name: string; phone: string | null } | null
  services: { id: string; name: string } | null
}
interface Barber { id: string; name: string; avatar_url: string | null; days_off?: number[] | null }
interface ServiceLite {
  id: string; name: string; price: number; duration_min: number
  kind: string | null; bookable_alone: boolean | null; includes: string[]; exclusive_group: string | null
  pose_after_min?: number | null; pose_min?: number | null
}

interface Props {
  /** SPEC 4.33: "Ce client a terminé ?" pop-up switched on in Réglages → Salon (off by default). */
  closePopup?: boolean
  business: { id: string; name: string; slug: string; currency: string; timezone: string }
  ymd: string
  nowMs: number
  accent: string
  barbers: Barber[]
  services: ServiceLite[]
  hours: DayHours[]
  hasHours: boolean
  initialAppts: TodayAppointment[]
  revenueToday: number
  kridiToday?: number
  lowStock: number
  reminders: ReminderAppt[]
  remindedIds: string[]
  tomorrowLabel: string
  /** Today's absences / closures (SPEC 4.20). */
  timeOff?: TimeOff[]
  /** Finished ("Terminé") but not paid, the shop's last N days (SPEC 4.38). */
  unpaid?: TodayAppointment[]
  /** How many wait on the Non encaissés page (older Terminé + Pas clôturés). */
  olderUnpaid?: number
  /** Loyal clients' dates still to be placed. */
  toReplace?: number
  /** SPEC 4.43: new online bookings to confirm by WhatsApp (only when the shop turned it on). */
  waConfirm?: { rows: (WaListRow & { employee_id: string | null })[]; doneIds: string[] } | null
}

const APPT_SELECT =
  'id, starts_at, ends_at, status, pose_from, pose_until, price, items_summary, notes, source, employee_id, service_id, client_id, clients(id, name, phone), services(id, name)'

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100 text-blue-800',
  completed: 'bg-amber-100 text-amber-800',
  paid: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
  no_show: 'bg-gray-200 text-gray-700',
  overdue: 'bg-orange-100 text-orange-800',
}

const REFRESH_EVERY_MS = 60_000

export function TodayView({
  business, ymd, nowMs, accent, barbers, services, hours, hasHours, initialAppts, revenueToday, kridiToday = 0, lowStock,
  reminders, remindedIds, tomorrowLabel, timeOff = [], unpaid = [], olderUnpaid = 0, toReplace = 0, closePopup = false, waConfirm = null,
}: Props) {
  const router = useRouter()
  const supabase = createClient()
  const tz = business.timezone
  const money = (n: number) => formatCurrency(n, business.currency, 'fr-FR')
  const timeOf = (iso: string) => formatInBusinessTimezone(iso, tz, 'time', 'fr')

  const [appts, setAppts] = useState(initialAppts)
  const [now, setNow] = useState(nowMs)
  const [barberId, setBarberId] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [origin, setOrigin] = useState('')
  const [copied, setCopied] = useState(false)
  const [linkShared, setLinkShared] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [showCancelled, setShowCancelled] = useState(false)
  const [postponeId, setPostponeId] = useState<string | null>(null)
  // SPEC 4.19: "Malik a fini à quelle heure ?" when Terminé / Encaisser comes 15+ min after the planned end.
  const [endAsk, setEndAsk] = useState<{ appt: TodayAppointment; action: 'finish' | 'charge'; at: number } | null>(null)
  const searchParams = useSearchParams()

  // ── keep the screen up to date ────────────────────────────────────────
  // The server re-sends the day's bookings after router.refresh(); copy them into state so an
  // online booking (or a change from another phone) shows without reloading the page.
  const firstSync = useRef(true)
  useEffect(() => {
    if (firstSync.current) { firstSync.current = false; return }
    setAppts(initialAppts)
  }, [initialAppts])

  const working = useRef(false) // do not refresh in the middle of one of our own saves
  const lastRefresh = useRef(0)

  useEffect(() => {
    setOrigin(window.location.origin)
    try {
      setLinkShared(localStorage.getItem('bb_link_shared') === '1')
      setDismissed(localStorage.getItem('bb_checklist_dismissed') === '1')
    } catch { /* storage unavailable */ }
    const tick = setInterval(() => setNow(Date.now()), 30_000)

    const refresh = () => {
      if (document.visibilityState !== 'visible' || working.current) return
      if (Date.now() - lastRefresh.current < 5_000) return
      lastRefresh.current = Date.now()
      setNow(Date.now())
      router.refresh()
    }
    const poll = setInterval(refresh, REFRESH_EVERY_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(tick); clearInterval(poll)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [router])

  const barberName = (id: string | null) => barbers.find((b) => b.id === id)?.name ?? null
  const forBarber = useMemo(() => appts.filter((a) => !barberId || a.employee_id === barberId), [appts, barberId])
  const cancelledCount = forBarber.filter((a) => a.status === 'cancelled').length
  const visible = useMemo(
    () => forBarber.filter((a) => showCancelled || a.status !== 'cancelled').sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    [forBarber, showCancelled],
  )
  const next = pickNextAppointment(appts, now, barberId || undefined)

  // Estimated delay per barber (SPEC 4.16), from the last closed visit; same numbers the client sees.
  const delays = useMemo(() => {
    const byBarber = new Map<string, TodayAppointment[]>()
    for (const a of appts) {
      if (!a.employee_id) continue
      byBarber.set(a.employee_id, [...(byBarber.get(a.employee_id) ?? []), a])
    }
    const out = new Map<string, { minutes: number; startsAt: number; arriveAt: number }>()
    for (const list of byBarber.values()) {
      const r = estimateDelays(list.map((a) => ({ ...a, closed_at: a.closed_at ?? null })), now)
      for (const a of list) {
        const notice = delayNotice(r, a)
        if (notice) out.set(a.id, { ...notice, startsAt: r.start[a.id] })
      }
    }
    return out
  }, [appts, now])
  const delayMessage = (a: TodayAppointment, d: { minutes: number; arriveAt: number }) =>
    fmt(T.delayWhatsapp, { name: a.clients?.name ?? '', n: d.minutes, time: timeOf(new Date(d.arriveAt).toISOString()), shop: business.name })
  const counts = countDoneRemaining(appts, barberId || undefined, now)
  const overdue = forBarber.filter((a) => isOverdue(a, now)).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const summaryOf = (a: TodayAppointment) => a.items_summary ?? a.services?.name ?? ''
  // SPEC 4.41: a visit with a pose says when the barber is free inside it (own line on the cards, readable on a phone).
  const poseText = (a: TodayAppointment) => (a.pose_from && a.pose_until ? fmt(fr.booking.poseLine, { from: timeOf(a.pose_from), until: timeOf(a.pose_until) }) : '')
  const clientOf = (a: TodayAppointment) => a.clients?.name ?? T.walkInClient

  // ── status buttons ────────────────────────────────────────────────────
  // Absent / Annuler are one tap: keep a way back (banner, and "Rétablir" on the visit).
  const [undo, setUndo] = useState<{ id: string; status: string; text: string } | null>(null)
  async function setStatus(id: string, status: string, closedAt?: string) {
    const before = appts
    working.current = true
    setBusy(id); setError(null)
    // closed_at is set by the database (migration 045), or given by the barber (SPEC 4.19); mirrored here
    // so the delay estimate moves at once.
    const closing = ['completed', 'paid', 'no_show', 'cancelled'].includes(status)
    setAppts((l) => l.map((a) => (a.id === id ? { ...a, status, closed_at: closing ? (closedAt ?? a.closed_at ?? new Date().toISOString()) : null } : a)))
    const { error: err } = await supabase.from('appointments').update(closedAt ? { status, closed_at: closedAt } : { status }).eq('id', id)
    setBusy(null)
    working.current = false
    if (err) { setAppts(before); setError(err.message?.includes('slot_already_booked') ? T.restoreTaken : T.errorGeneric); return }
    const prev = before.find((a) => a.id === id)
    setUndo(prev && (status === 'no_show' || status === 'cancelled')
      ? { id, status: prev.status, text: fmt(status === 'no_show' ? T.markedAbsent : T.markedCancelled, { name: clientOf(prev) }) }
      : null)
    router.refresh()
  }

  // SPEC 4.37: Encaisser opens the sheet on this page (the full Caisse stays in Recettes).
  const [chargeId, setChargeId] = useState<string | null>(null)
  const [paidIds, setPaidIds] = useState<Set<string>>(new Set())
  const [paidNote, setPaidNote] = useState<string | null>(null)
  function charge(a: TodayAppointment) {
    setError(null)
    setChargeId(a.id)
  }
  function charged(id: string, message: string) {
    setChargeId(null)
    setPaidIds((s) => new Set(s).add(id))
    setAppts((l) => l.map((a) => (a.id === id ? { ...a, status: 'paid' } : a)))
    setPaidNote(message)
    router.refresh()
  }

  /** Terminé / Encaisser: asks when the client really finished if the tap is late (SPEC 4.19). */
  function closeVisit(a: TodayAppointment, action: 'finish' | 'charge') {
    const at = Date.now()
    if (needsEndTimeQuestion(a, at)) { setEndAsk({ appt: a, action, at }); return }
    if (action === 'finish') void setStatus(a.id, 'completed')
    else charge(a)
  }

  async function answerEnd(atIso: string) {
    const ask = endAsk
    if (!ask) return
    setEndAsk(null)
    if (ask.action === 'finish') { await setStatus(ask.appt.id, 'completed', atIso); return }
    // Encaisser: keep the real end on the visit; the payment closes it and the database keeps this time.
    const { error: err } = await supabase.from('appointments').update({ closed_at: atIso }).eq('id', ask.appt.id)
    if (err) { setError(T.errorGeneric); return }
    charge(ask.appt)
  }

  // Tapped the "Ce client a terminé ?" notification: /dashboard?close=<id> opens the question here.
  const closeParam = searchParams.get('close')
  const handledClose = useRef<string | null>(null)
  useEffect(() => {
    if (!closeParam || handledClose.current === closeParam) return
    const a = appts.find((x) => x.id === closeParam)
    if (!a) return
    handledClose.current = closeParam
    // Already closed (by a barber, or earlier): nothing to ask (SPEC 4.35).
    if (a.status !== 'pending' && a.status !== 'confirmed') return
    queueMicrotask(() => closeVisit(a, 'charge'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeParam, appts])

  function showOverdue() {
    const first = overdue[0]
    if (!first) return
    setExpanded(first.id)
    setTimeout(() => document.getElementById(`appt-${first.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
  }

  // ── walk-in ───────────────────────────────────────────────────────────
  const cartServices: CartService[] = useMemo(
    () => services.map((s) => ({
      id: s.id, name: s.name, price: Number(s.price), duration_min: s.duration_min,
      kind: s.kind === 'supplement' ? 'supplement' : 'main', bookable_alone: !!s.bookable_alone,
      bookable_online: true, is_active: true, includes: s.includes ?? [], exclusive_group: s.exclusive_group ?? null,
    })),
    [services],
  )
  const [sheet, setSheet] = useState(false)
  const walkInServices = useMemo(() => {
    const own = cartServices.filter((s) => s.kind === 'main' || s.bookable_alone)
    return own.length ? own : cartServices
  }, [cartServices])
  const [wiService, setWiService] = useState('')
  const [wiExtras, setWiExtras] = useState<string[]>([])
  const [wiBarber, setWiBarber] = useState('')
  const [wiName, setWiName] = useState('')
  const [wiPhone, setWiPhone] = useState('')
  const [wiSaving, setWiSaving] = useState(false)
  const [wiError, setWiError] = useState<string | null>(null)

  const wiSvc = cartServices.find((s) => s.id === wiService) ?? null
  const wiBlocked = useMemo(() => new Set(wiSvc?.includes ?? []), [wiSvc])
  const supplementChoices = wiSvc && wiSvc.kind === 'main' ? cartServices.filter((s) => s.kind === 'supplement') : []
  const wiTotals = previewSelection({
    service: wiSvc, offer: null, services: cartServices,
    extras: wiExtras.map((id) => cartServices.find((s) => s.id === id)).filter((s): s is CartService => !!s),
  })
  const wiPose = useMemo(() => {
    const r = visitPose(wiTotals.lines, new Map(services.map((s) => [s.id, s])))
    return r.ok ? r.pose : null
  }, [wiTotals.lines, services])

  useEffect(() => {
    if (!sheet) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheet(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [sheet])

  const estimate = useMemo(() => {
    if (!sheet || !wiSvc || wiTotals.totalDuration <= 0) return null
    const [y, m, d] = ymd.split('-').map(Number)
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    const dayHours = computeEffectiveHours(hours).find((h) => h.day_of_week === dow)
    const nowMinutes = minutesInTimezone(new Date(now).toISOString(), tz)
    const candidates: (string | null)[] = wiBarber ? [wiBarber] : barbers.length ? barbers.map((b) => b.id) : [null]
    let best: { start: number; barber: string | null } | null = null
    // Absences, closures and regular days off count as busy (SPEC 4.20): no walk-in for an absent barber.
    const off = absencesOn(ymd, tz, timeOff, barbers)
    for (const id of candidates) {
      const busyRanges: MinuteRange[] = [
        // SPEC 4.41: the barber is free during a client's pose, so a walk-in can fit in it.
        ...appts.filter((a) => !['cancelled', 'no_show'].includes(a.status) && (id === null || a.employee_id === id)).flatMap(splitBooked),
        ...absenceBusy(off, id),
      ].map((a) => ({ start: minutesInTimezone(a.starts_at, tz), end: minutesInTimezone(a.ends_at, tz) || 24 * 60 }))
      const start = nextFreeStart({ dayHours, durationMin: wiTotals.totalDuration, busy: busyRanges, nowMinutes })
      if (start !== null && (!best || start < best.start)) best = { start, barber: id }
    }
    return best
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, wiSvc, wiTotals.totalDuration, wiBarber, appts, now, hours, barbers, tz, ymd, timeOff])

  function openSheet() {
    setWiError(null); setWiName(''); setWiPhone(''); setWiBarber(barberId); setWiExtras([])
    setWiService((cur) => cur || walkInServices[0]?.id || '')
    setSheet(true)
  }

  function pickService(id: string) {
    setWiService(id)
    setWiExtras([]) // supplements depend on the main service (what it already includes)
  }

  async function addWalkIn() {
    if (!wiSvc || !estimate) return
    setWiSaving(true); setWiError(null); working.current = true
    let createdAppointmentId: string | null = null
    try {
      let clientId: string | null = null
      const name = wiName.trim()
      const phone = wiPhone.trim()
      if (name) {
        if (phone) {
          const found = await findClientByPhone(supabase, business.id, phone)
          clientId = found?.id ?? null
        }
        if (!clientId) {
          const { data: created, error: cErr } = await supabase.from('clients').insert({ business_id: business.id, name, phone: normalizePhone(phone) ?? (phone || null) }).select('id').single()
          if (cErr || !created) throw new Error('client')
          clientId = created.id
        }
      }
      const startsAt = zonedDateTime(ymd, estimate.start, tz)
      const endsAt = new Date(startsAt.getTime() + wiTotals.totalDuration * 60_000)
      const withExtras = wiTotals.lines.length > 1
      const { data, error: aErr } = await supabase.from('appointments').insert({
        business_id: business.id, client_id: clientId, employee_id: estimate.barber, service_id: wiSvc.id,
        starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
        status: 'confirmed', source: 'manual', price: wiTotals.totalPrice,
        ...(withExtras ? { items_summary: wiTotals.summary } : {}),
        // SPEC 4.41: the walk-in is placed as one block (safe side); its pose is stored so the barber is free then.
        ...(wiPose ? poseColumns(startsAt.getTime(), wiPose) : {}),
      }).select(APPT_SELECT).single()
      if (aErr || !data) {
        setWiError(aErr?.message?.includes('slot_already_booked') ? T.errorTaken : T.errorGeneric)
        return
      }
      createdAppointmentId = data.id

      if (withExtras) {
        // The lines let the POS charge the supplements; without them the sale would be too low,
        // so if they cannot be saved the booking is removed again and the barber can retry.
        const { error: iErr } = await supabase.from('appointment_items').insert(
          wiTotals.lines.map((l, i) => ({
            appointment_id: data.id, business_id: business.id, service_id: l.service_id,
            name: l.name, price: l.price, duration_min: l.duration_min, position: i,
          })),
        )
        if (iErr) {
          await supabase.from('appointments').delete().eq('id', data.id)
          createdAppointmentId = null
          setWiError(T.errorGeneric)
          return
        }
      }

      setAppts((l) => [...l, data as unknown as TodayAppointment])
      createdAppointmentId = null
      setSheet(false)
      router.refresh()
    } catch {
      if (createdAppointmentId) await supabase.from('appointments').delete().eq('id', createdAppointmentId)
      setWiError(T.errorGeneric)
    } finally {
      setWiSaving(false); working.current = false
    }
  }

  // ── share link + checklist ────────────────────────────────────────────
  const link = origin ? `${origin}/book/${business.slug}` : ''
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true); setLinkShared(true)
      try { localStorage.setItem('bb_link_shared', '1') } catch { /* ignore */ }
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked */ }
  }
  const steps = [
    { key: 'barbers', label: T.stepBarbers, done: barbers.length > 0, href: '/settings?tab=employees' },
    { key: 'hours', label: T.stepHours, done: hasHours, href: '/settings' },
    { key: 'link', label: T.stepLink, done: linkShared, href: null as string | null },
  ]
  const showChecklist = !dismissed && steps.some((s) => !s.done)

  const minsTo = (iso: string) => Math.round((new Date(iso).getTime() - now) / 60_000)
  const style = { '--accent': accent } as React.CSSProperties

  // Supplement chips in the walk-in sheet: independent ones first, then each single-choice group.
  const supplementBlocks: { group: string | null; items: CartService[] }[] = []
  const independent = supplementChoices.filter((s) => !s.exclusive_group)
  if (independent.length) supplementBlocks.push({ group: null, items: independent })
  for (const g of Array.from(new Set(supplementChoices.map((s) => s.exclusive_group).filter((g): g is string => !!g)))) {
    supplementBlocks.push({ group: g, items: supplementChoices.filter((s) => s.exclusive_group === g) })
  }

  return (
    <div style={style}>
      <Header title={T.title} />
      <main className="p-4 md:p-6 space-y-4 max-w-3xl pb-28">
        {error && <p role="alert" className="text-sm rounded-lg border border-red-200 bg-red-50 text-red-700 px-3 py-2">{error}</p>}

        <PushBanner />

        {paidNote && (
          <div role="status" className="flex items-center gap-3 rounded-lg bg-[#0e0e0f] text-white px-3 py-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 text-sm">{paidNote}</span>
            <button type="button" onClick={() => setPaidNote(null)} aria-label={fr.charge.cancel} className="shrink-0 p-2 -mr-2"><X className="w-4 h-4" /></button>
          </div>
        )}

        {undo && (
          <div role="status" className="flex items-center gap-3 rounded-lg bg-[#0e0e0f] text-white px-3 py-2">
            <span className="min-w-0 flex-1 text-sm">{undo.text}</span>
            <button type="button" onClick={() => void setStatus(undo.id, undo.status)} className="shrink-0 min-h-[40px] px-3 rounded-md bg-white text-[#111] text-sm font-bold">{T.undo}</button>
          </div>
        )}

        {/* Barber filter */}
        {barbers.length > 1 && (
          <div className="flex flex-wrap gap-2" role="group">
            {[{ id: '', name: T.all }, ...barbers].map((b) => (
              <button key={b.id || 'all'} type="button" aria-pressed={barberId === b.id} onClick={() => setBarberId(b.id)}
                className={`shrink-0 min-h-[40px] rounded-full border px-4 text-sm font-medium transition-colors ${barberId === b.id ? 'bg-[#0e0e0f] text-white border-[#0e0e0f]' : 'bg-white text-gray-700 border-gray-300'}`} title={b.name}>
                {b.id ? shortName(b.name) : b.name}
              </button>
            ))}
          </div>
        )}

        {/* Absences / closures today (SPEC 4.20) */}
        {absencesOn(ymd, tz, timeOff, barbers).filter((x) => !barberId || x.employeeId === null || x.employeeId === barberId).map((x, i) => (
          <div key={x.id ?? `regular-${x.employeeId}-${i}`} className="rounded-xl border border-dashed border-gray-300 bg-gray-100 px-3 py-2.5 text-sm text-gray-800">
            <span className="font-semibold">{x.employeeId ? (x.regular ? fmt(fr.absence.weeklyOff, { name: shortName(barberName(x.employeeId) ?? '') }) : fmt(fr.absence.away, { name: shortName(barberName(x.employeeId) ?? '') })) : fr.absence.shopClosed}</span>
            <span className="text-gray-500"> · {x.allDay ? fr.absence.allDayLabel : `${timeOf(x.from)}–${timeOf(x.to)}`}{x.note ? ` · ${x.note}` : ''}</span>
          </div>
        ))}

        {/* Strip */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white border border-gray-200 p-4">
            <div className="text-2xl font-bold text-gray-900 tabular-nums">{counts.done}<span className="text-gray-400"> / {counts.done + counts.remaining + counts.overdue}</span></div>
            <div className="text-xs text-gray-500 mt-0.5">{fmt(T.done, { n: counts.done })} · {fmt(T.remaining, { n: counts.remaining })}</div>
          </div>
          <div className="rounded-xl bg-white border border-gray-200 p-4">
            <div className="text-2xl font-bold text-gray-900 tabular-nums">{money(revenueToday)}</div>
            <div className="text-xs text-gray-500 mt-0.5">{T.revenue}</div>
            {kridiToday > 0 && <div className="text-xs font-semibold text-orange-600 mt-0.5">{fmt(fr.kridi.kridiToday, { amount: money(kridiToday) })}</div>}
          </div>
        </div>

        {overdue.length > 0 && (
          <button type="button" onClick={showOverdue} className="w-full text-left text-sm font-semibold rounded-lg border-2 border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,white)] text-gray-900 px-3 py-3 min-h-[48px]">
            {fmt(T.overdueBanner, { n: overdue.length })}
          </button>
        )}

        {/* Finished but not paid: without this the money never reaches Recettes. */}
        {(() => {
          // Today's list is live (this screen's own taps); older days come from the server.
          const todayIds = new Set(appts.map((a) => a.id))
          const list = [...unpaid.filter((a) => !todayIds.has(a.id)), ...appts.filter((a) => a.status === 'completed')]
            .filter((a) => !paidIds.has(a.id))
            .filter((a) => !barberId || a.employee_id === barberId)
          // SPEC 4.38: older ones wait on the Non encaissés page; a link even when this box is empty.
          const older = olderUnpaid > 0 ? (
            <Link href="/non-encaisses" className="flex items-center justify-between gap-2 min-h-[44px] text-sm font-semibold text-orange-900 underline underline-offset-2">
              {fmt(T.olderUnpaid, { n: olderUnpaid })} <span aria-hidden>→</span>
            </Link>
          ) : null
          if (list.length === 0) return older ? <section className="rounded-xl border border-orange-200 bg-orange-50 px-3">{older}</section> : null
          return (
            <section className="rounded-xl border-2 border-orange-300 bg-orange-50 p-3 space-y-2">
              <h2 className="text-sm font-bold text-orange-900">{fmt(T.toCharge, { n: list.length })}</h2>
              {list.map((a) => (
                <div key={a.id} className="flex items-center gap-2 rounded-lg bg-white p-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-gray-900 truncate">{clientOf(a)}</div>
                    <div className="text-xs text-gray-500 truncate">{formatInBusinessTimezone(a.starts_at, tz, 'date', 'fr')} · {timeOf(a.starts_at)}{a.price != null ? ` · ${money(Number(a.price))}` : ''}</div>
                  </div>
                  <button type="button" onClick={() => charge(a)} className="min-h-[44px] px-4 rounded-lg bg-[#0e0e0f] text-white text-sm font-semibold">{T.charge}</button>
                </div>
              ))}
              {older}
            </section>
          )
        })()}

        {toReplace > 0 && (
          <Link href="/crm?view=fideles" className="block text-sm font-semibold rounded-lg border border-orange-300 bg-orange-50 text-orange-900 px-3 py-3 min-h-[48px]">
            {fmt(T.toReplace, { n: toReplace })}
          </Link>
        )}

        {lowStock > 0 && (
          <Link href="/inventory" className="block text-sm rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2">{fmt(T.lowStock, { n: lowStock })}</Link>
        )}

        {/* Next client */}
        {next ? (
          <section className="rounded-2xl bg-[#0e0e0f] text-white p-5 shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">{next.current ? T.inProgress : T.next}</span>
              <span className="text-sm text-white/60 tabular-nums">
                {next.current ? fmt(T.endsAt, { time: timeOf(next.appt.ends_at) }) : minsTo(next.appt.starts_at) <= 0 ? T.startsNow : fmt(T.inMinutes, { n: minsTo(next.appt.starts_at) })}
              </span>
            </div>
            {!next.current && delays.get(next.appt.id) && (
              <div className="mt-2 inline-flex items-center rounded-full bg-orange-500/20 text-orange-200 text-xs font-semibold px-2.5 py-1">
                {fmt(T.delayNext, { n: delays.get(next.appt.id)!.minutes, time: timeOf(new Date(delays.get(next.appt.id)!.startsAt).toISOString()) })}
              </div>
            )}
            <div className="mt-3 flex items-baseline gap-3">
              <div className="text-4xl font-extrabold tabular-nums text-[var(--accent)]">{timeOf(next.appt.starts_at)}</div>
              <div className="min-w-0">
                <div className="text-lg font-semibold truncate">{clientOf(next.appt)}</div>
                <div className="text-sm text-white/70 truncate">{summaryOf(next.appt)}{barberName(next.appt.employee_id) ? ` · ${shortName(barberName(next.appt.employee_id)!)}` : ''}</div>
                {poseText(next.appt) && <div className="text-xs text-white/70">{poseText(next.appt)}</div>}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button type="button" disabled={busy === next.appt.id} onClick={() => closeVisit(next.appt, 'finish')}
                className="min-h-[52px] rounded-xl bg-[var(--accent)] text-[#111] font-bold text-base disabled:opacity-60">{T.finish}</button>
              <button type="button" onClick={() => closeVisit(next.appt, 'charge')}
                className="min-h-[52px] rounded-xl bg-white/10 text-white font-semibold text-base">{T.charge}</button>
            </div>
            <div className="mt-2 flex gap-2">
              {['pending', 'confirmed'].includes(next.appt.status) && (
                <button type="button" onClick={() => setPostponeId(next.appt.id)}
                  className="flex-1 min-h-[44px] rounded-xl text-sm text-white/80 hover:text-white">{fr.agenda.postpone.button}</button>
              )}
              <button type="button" disabled={busy === next.appt.id} onClick={() => void setStatus(next.appt.id, 'no_show')}
                className="flex-1 min-h-[44px] rounded-xl text-sm text-white/60 hover:text-white">{T.noShow}</button>
            </div>
          </section>
        ) : forBarber.some((a) => a.status !== 'cancelled') && overdue.length === 0 ? (
          <p className="rounded-xl bg-white border border-gray-200 p-4 text-sm text-gray-600">{T.nothingLeft}</p>
        ) : null}

        {/* Timeline */}
        <section>
          <h2 className="text-sm font-semibold text-gray-900 mb-2">{T.timeline}</h2>
          {visible.length === 0 ? (
            <div className="rounded-xl bg-white border border-gray-200 p-6 text-center">
              <div className="font-medium text-gray-900">{T.empty}</div>
              <p className="text-sm text-gray-500 mt-1">{T.emptyHint}</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {visible.map((a) => {
                const open = expanded === a.id
                const late = isOverdue(a, now)
                const dim = ['completed', 'paid', 'cancelled', 'no_show'].includes(a.status)
                const canAct = ['pending', 'confirmed'].includes(a.status)
                const label = late ? T.status.overdue : (T.status as Record<string, string>)[a.status] ?? a.status
                return (
                  <li key={a.id} id={`appt-${a.id}`} className={`rounded-xl border ${late ? 'border-2 border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,white)]' : 'bg-white border-gray-200'} ${dim ? 'opacity-70' : ''}`}>
                    <button type="button" onClick={() => setExpanded(open ? null : a.id)} aria-expanded={open}
                      className="w-full flex items-center gap-3 p-3 text-left min-h-[60px]">
                      <div className="w-14 shrink-0 text-base font-bold text-gray-900 tabular-nums">{timeOf(a.starts_at)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-gray-900 truncate">{clientOf(a)}{a.recurring_id && <span className="ml-2 text-xs font-semibold text-gray-500">🔁 {fr.recurring.badge}</span>}</div>
                        <div className="text-xs text-gray-500 truncate">{summaryOf(a)}{!barberId && barberName(a.employee_id) ? ` · ${shortName(barberName(a.employee_id)!)}` : ''}</div>
                        {poseText(a) && <div className="text-xs font-medium text-teal-700" data-testid="pose-line">{poseText(a)}</div>}
                      </div>
                      {delays.get(a.id) && <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-orange-100 text-orange-800 tabular-nums">{fmt(T.delayChip, { n: delays.get(a.id)!.minutes })}</span>}
                      <span className={`shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS_STYLE[late ? 'overdue' : a.status] ?? 'bg-gray-100 text-gray-700'}`}>{label}</span>
                      <ChevronDown className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {/* Silent nudge (SPEC 4.18): time is over and nothing was tapped. Always visible, no sound. */}
                    {late && !open && (
                      <div className="px-3 pb-3 -mt-1">
                        <div className="text-sm font-semibold text-gray-900 mb-2">{T.nudgeAsk}</div>
                        <div className="grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => closeVisit(a, 'charge')}
                            className="min-h-[48px] rounded-lg bg-[var(--accent)] text-[#111] text-sm font-bold">{T.charge}</button>
                          <button type="button" disabled={busy === a.id} onClick={() => closeVisit(a, 'finish')}
                            className="min-h-[48px] rounded-lg bg-[#0e0e0f] text-white text-sm font-semibold disabled:opacity-60">{T.finish}</button>
                        </div>
                        <button type="button" disabled={busy === a.id} onClick={() => void setStatus(a.id, 'no_show')}
                          className="mt-1 w-full min-h-[40px] text-sm text-gray-600">{T.noShow}</button>
                      </div>
                    )}
                    {open && (
                      <div className="px-3 pb-3 flex flex-wrap gap-2">
                        {/* Warn a client of the delay in one tap. Built, off until after the first pilot (SPEC 4.16). */}
                        {DELAY_WHATSAPP_ENABLED && delays.get(a.id) && reminderUrl(a.clients?.phone, '') && (
                          <a href={reminderUrl(a.clients?.phone, delayMessage(a, delays.get(a.id)!))!} target="_blank" rel="noopener noreferrer"
                            className="min-h-[44px] px-4 rounded-lg border border-green-600 text-green-700 text-sm font-semibold inline-flex items-center">{T.delayWarn}</a>
                        )}
                        {canAct && <button type="button" disabled={busy === a.id} onClick={() => closeVisit(a, 'finish')} className="min-h-[44px] px-4 rounded-lg bg-[#0e0e0f] text-white text-sm font-semibold">{T.finish}</button>}
                        {a.status !== 'paid' && a.status !== 'cancelled' && a.status !== 'no_show' && (
                          <button type="button" onClick={() => closeVisit(a, 'charge')} className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-semibold text-gray-800">{T.charge}</button>
                        )}
                        {canAct && <button type="button" onClick={() => setPostponeId(a.id)} className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-semibold text-gray-800">{fr.agenda.postpone.button}</button>}
                        {canAct && <button type="button" disabled={busy === a.id} onClick={() => void setStatus(a.id, 'no_show')} className="min-h-[44px] px-4 rounded-lg text-sm text-gray-600">{T.noShow}</button>}
                        {canAct && <button type="button" disabled={busy === a.id} onClick={() => void setStatus(a.id, 'cancelled')} className="min-h-[44px] px-4 rounded-lg text-sm text-red-600">{T.cancel}</button>}
                        {(a.status === 'no_show' || a.status === 'cancelled') && <button type="button" disabled={busy === a.id} onClick={() => void setStatus(a.id, 'confirmed')} className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm font-semibold text-gray-800">{T.restore}</button>}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {cancelledCount > 0 && (
            <button type="button" onClick={() => setShowCancelled((v) => !v)} className="mt-2 min-h-[44px] text-sm text-gray-500 underline">
              {showCancelled ? T.hideCancelled : fmt(T.showCancelled, { n: cancelledCount })}
            </button>
          )}
        </section>

        {waConfirm && (
          <WaListCard kind="confirm" testId="wa-confirm-card" shop={business.name} timezone={tz} doneIds={waConfirm.doneIds}
            rows={waConfirm.rows.filter((r) => !barberId || r.employee_id === barberId)} />
        )}
        <RemindersCard
          appts={reminders.filter((a) => !barberId || a.employee_id === barberId)}
          remindedIds={remindedIds} day={tomorrowLabel} shopName={business.name} timezone={tz}
        />

        {(() => {
          const target = appts.find((a) => a.id === postponeId)
          if (!target) return null
          return (
            <PostponeSheet
              appt={{ id: target.id, starts_at: target.starts_at, ends_at: target.ends_at, employee_id: target.employee_id, clientName: clientOf(target), clientPhone: target.clients?.phone }}
              ymdNow={ymd} timezone={tz} hours={hours} barbers={barbers}
              onClose={() => setPostponeId(null)}
              onDone={() => { setPostponeId(null); router.refresh() }}
            />
          )
        })()}

        {/* Checklist */}
        {showChecklist && (
          <section className="rounded-xl bg-white border border-gray-200 p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">{T.checklistTitle}</h2>
              <button type="button" onClick={() => { setDismissed(true); try { localStorage.setItem('bb_checklist_dismissed', '1') } catch { /* ignore */ } }} className="text-xs text-gray-500 hover:underline">{T.dismiss}</button>
            </div>
            <ul className="mt-2 space-y-1">
              {steps.map((s) => (
                <li key={s.key} className="flex items-center gap-3 min-h-[44px]">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${s.done ? 'bg-green-100 text-green-700' : 'border-2 border-gray-300'}`}>{s.done && <Check className="w-4 h-4" />}</span>
                  <span className={`text-sm flex-1 ${s.done ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{s.label}</span>
                  {!s.done && (s.href ? <Link href={s.href} className="text-sm font-medium text-blue-600">{T.go}</Link> : <button type="button" onClick={() => void copyLink()} className="text-sm font-medium text-blue-600">{T.copy}</button>)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Share link */}
        <section className="rounded-xl bg-white border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-900">{T.linkTitle}</h2>
          <p className="text-xs text-gray-500 mt-0.5">{T.linkHint}</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-800">{link || '…'}</code>
            <button type="button" onClick={() => void copyLink()} className="inline-flex items-center gap-1.5 shrink-0 min-h-[40px] rounded-lg border border-gray-300 bg-white px-3 text-sm font-medium text-gray-700">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? T.copied : T.copy}
            </button>
          </div>
        </section>
      </main>

      {/* Walk-in button */}
      <button type="button" onClick={openSheet}
        className={`${FAB_POSITION} inline-flex items-center gap-2 h-14 px-5 rounded-full bg-[var(--accent)] text-[#111] font-bold shadow-xl`}>
        <Plus className="w-5 h-5" /> {T.walkInButton}
      </button>

      {/* Walk-in sheet */}
      {/* SPEC 4.33: "Ce client a terminé ?" once a visit's time is over (the barber filter applies); hidden while a sheet is open. */}
      <ClosePopup active={closePopup && !endAsk && !sheet && !postponeId && !chargeId} busy={busy !== null} timezone={tz}
        visits={forBarber.map((a) => ({ id: a.id, status: a.status, starts_at: a.starts_at, ends_at: a.ends_at, client: clientOf(a), barber: barbers.length > 1 ? barberName(a.employee_id) : null }))}
        onFinish={(id) => { const a = appts.find((x) => x.id === id); if (a) closeVisit(a, 'finish') }}
        onCharge={(id) => { const a = appts.find((x) => x.id === id); if (a) closeVisit(a, 'charge') }} />

      {chargeId && (
        <ChargeSheet appointmentId={chargeId} money={money} timeOf={(iso) => `${formatInBusinessTimezone(iso, tz, 'date', 'fr')} · ${timeOf(iso)}`}
          onClose={() => setChargeId(null)} onPaid={(m) => charged(chargeId, m)} />
      )}

      {endAsk && (
        <EndTimeSheet clientName={clientOf(endAsk.appt)} endsAt={endAsk.appt.ends_at} nowMs={endAsk.at} timezone={tz}
          onPick={(at) => void answerEnd(at)} onClose={() => setEndAsk(null)} />
      )}

      {sheet && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={T.walkInTitle}>
          <div className="absolute inset-0 bg-black/60" onClick={() => setSheet(false)} />
          <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">{T.walkInTitle}</h2>
              <button type="button" onClick={() => setSheet(false)} aria-label={fr.nav.close} className="p-2 rounded-lg text-gray-500"><X className="w-5 h-5" /></button>
            </div>

            {walkInServices.length === 0 ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p>{T.noServices}</p>
                <Link href="/settings?tab=services" className="mt-2 inline-block min-h-[44px] leading-[44px] font-semibold underline">{T.openSettings}</Link>
              </div>
            ) : (
              <>
                <div className="mt-3 text-xs font-medium text-gray-500">{T.service}</div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {walkInServices.map((s) => (
                    <button key={s.id} type="button" aria-pressed={wiService === s.id} onClick={() => pickService(s.id)}
                      className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${wiService === s.id ? 'bg-[#0e0e0f] text-white border-[#0e0e0f]' : 'bg-white text-gray-700 border-gray-300'}`}>
                      {s.name} · {s.duration_min} min
                    </button>
                  ))}
                </div>

                {supplementBlocks.length > 0 && (
                  <>
                    <div className="mt-4 text-xs font-medium text-gray-500">{T.extrasTitle}</div>
                    {supplementBlocks.map((blk) => (
                      <div key={blk.group ?? '_'} className="mt-1">
                        {blk.group && <div className="text-[11px] text-gray-400 mt-1">{fmt(T.singleChoiceGroup, { group: blk.group })}</div>}
                        <div className="mt-1 flex flex-wrap gap-2">
                          {blk.items.map((s) => {
                            const inc = wiBlocked.has(s.id)
                            const on = wiExtras.includes(s.id)
                            return (
                              <button key={s.id} type="button" aria-pressed={on || inc} disabled={inc}
                                onClick={() => setWiExtras((cur) => toggleAddOn(cur, s.id, cartServices, wiBlocked))}
                                className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${inc ? 'bg-gray-100 text-gray-400 border-gray-200' : on ? 'bg-[var(--accent)] text-[#111] border-[var(--accent)]' : 'bg-white text-gray-700 border-gray-300'}`}>
                                {inc ? `✓ ${s.name} · ${T.included}` : `${s.name} · +${money(s.price)}`}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {barbers.length > 1 && (
                  <>
                    <div className="mt-4 text-xs font-medium text-gray-500">{T.barber}</div>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {[{ id: '', name: T.firstFree }, ...barbers].map((b) => (
                        <button key={b.id || 'any'} type="button" aria-pressed={wiBarber === b.id} onClick={() => setWiBarber(b.id)}
                          className={`min-h-[44px] rounded-full border px-4 text-sm font-medium ${wiBarber === b.id ? 'bg-[#0e0e0f] text-white border-[#0e0e0f]' : 'bg-white text-gray-700 border-gray-300'}`}>
                          {b.id ? shortName(b.name) : b.name}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-medium text-gray-500">{T.name}</span>
                    <input value={wiName} onChange={(e) => setWiName(e.target.value)} autoComplete="off" className="mt-1 w-full min-h-[48px] rounded-lg border border-gray-300 px-3 text-base" />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-gray-500">{T.phone}</span>
                    <input value={wiPhone} onChange={(e) => setWiPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="off" className="mt-1 w-full min-h-[48px] rounded-lg border border-gray-300 px-3 text-base" />
                  </label>
                </div>

                {wiSvc && (
                  <div className="mt-4 flex items-center justify-between text-sm text-gray-700">
                    <span>{wiTotals.summary}</span>
                    <b className="tabular-nums">{fmt(T.total, { price: money(wiTotals.totalPrice), n: wiTotals.totalDuration })}</b>
                  </div>
                )}

                <div className="mt-2 rounded-xl bg-gray-50 border border-gray-200 p-3 text-sm text-gray-800" aria-live="polite">
                  {!wiService ? T.chooseService
                    : estimate ? (estimate.barber && barbers.length > 1 ? fmt(T.estimateWith, { time: formatMinutes(estimate.start), barber: shortName(barberName(estimate.barber) ?? '') }) : fmt(T.estimate, { time: formatMinutes(estimate.start) }))
                      : T.noSlot}
                </div>
                {wiError && <p role="alert" className="mt-2 text-sm text-red-600">{wiError}</p>}

                <button type="button" disabled={!estimate || wiSaving} onClick={() => void addWalkIn()}
                  className="mt-4 w-full min-h-[56px] rounded-xl bg-[#0e0e0f] text-white text-base font-bold disabled:opacity-40 inline-flex items-center justify-center gap-2">
                  {wiSaving ? <><Loader2 className="w-5 h-5 animate-spin" /> {T.adding}</> : T.add}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
