'use client'

// Phone "Agenda" for barbershop mode (docs/barbershop-mode/SPEC.md 4.3): one day as a vertical list,
// previous/next day (arrows or swipe), "Aujourd'hui", a barber filter, and a bottom sheet per
// appointment with the status actions, Encaisser, Call and WhatsApp. French only. Statuses are the
// existing `appointments.status` values; nothing new in the database.

import { useEffect, useMemo, useRef, useState } from 'react'
import { WaPicker } from '@/components/barbershop/wa-picker'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, MessageCircle, Phone, Plus, X, CalendarOff } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency, formatInBusinessTimezone } from '@/lib/utils'
import { isOverdue, localYmd } from '@/lib/barbershop-today'
import { formatPhone, whatsappNumber } from '@/lib/phone'
import { fr, fmt } from '@/lib/barbershop-fr'
import type { DayHours } from '@/lib/booking-availability'
import { NewAppointmentSheet, type NewApptService } from './new-appointment-sheet'
import { PostponeSheet } from './postpone-sheet'
import { FAB_POSITION } from '@/lib/barbershop-theme'
import { shortName } from '@/lib/barbershop-name'
import { needsEndTimeQuestion } from '@/lib/barbershop-delay'
import { EndTimeSheet } from '@/components/barbershop/end-time-sheet'
import { ChargeSheet } from '@/components/barbershop/charge-sheet'
import { absenceBusy, absencesOn, type TimeOff } from '@/lib/barbershop-absence'
import { AbsenceSheet } from './absence-sheet'
import type { PostponeTarget } from './postpone-sheet'

const A = fr.agenda

export interface AgendaAppointment {
  id: string; starts_at: string; ends_at: string; status: string; price: number | null
  items_summary: string | null; notes: string | null; source: string | null
  pose_from?: string | null; pose_until?: string | null
  recurring_id?: string | null; occurrence_date?: string | null
  /** SPEC 4.26: 'requested' = a time held for a client's move request, not a booking yet. */
  move_state?: string | null
  employee_id: string | null; service_id: string | null; client_id: string | null
  clients: { id: string; name: string; phone: string | null } | null
  services: { id: string; name: string } | null
}
interface Barber { id: string; name: string; avatar_url: string | null; days_off?: number[] | null }

interface Props {
  business: { id: string; name: string; slug: string; currency: string; timezone: string }
  /** SPEC 4.43: WhatsApp button offers ready texts (shop setting "Messages WhatsApp à la main"). */
  waManual?: boolean
  /** Absences / closures touching the days on screen (SPEC 4.20). */
  timeOff: TimeOff[]
  ymd: string
  today: string
  prevYmd: string
  nextYmd: string
  view: 'day' | 'week'
  weekDays: { ymd: string; closed: boolean }[]
  prevWeekYmd: string
  nextWeekYmd: string
  nowMs: number
  accent: string
  barbers: Barber[]
  closed: boolean
  owed: Record<string, number>
  hours: DayHours[]
  services: NewApptService[]
  initialAppts: AgendaAppointment[]
  /** Set when the barber tapped "Réserver" on a client: new appointments are for them. */
  bookFor?: { id: string; name: string; phone: string | null } | null
}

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
const SWIPE_MIN_PX = 70

/** Time of a tap (event handlers only). */
const tapTime = () => Date.now()

export function AgendaView({ business, ymd, today, prevYmd, nextYmd, view, weekDays, prevWeekYmd, nextWeekYmd, nowMs, accent, barbers, closed, owed, hours, services, initialAppts, bookFor = null, timeOff, waManual = false }: Props) {
  const router = useRouter()
  const supabase = createClient()
  const tz = business.timezone
  const money = (n: number) => formatCurrency(n, business.currency, 'fr-FR')
  const timeOf = (iso: string) => formatInBusinessTimezone(iso, tz, 'time', 'fr')

  const [appts, setAppts] = useState(initialAppts)
  const [now, setNow] = useState(nowMs)
  const [barberId, setBarberId] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCancelled, setShowCancelled] = useState(false)
  const [creating, setCreating] = useState(false)
  const [postponeId, setPostponeId] = useState<string | null>(null)

  // The server sends the day again after router.refresh() or when the day changes.
  useEffect(() => { setAppts(initialAppts) }, [initialAppts])

  const working = useRef(false)
  const lastRefresh = useRef(0)
  useEffect(() => {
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

  useEffect(() => {
    if (!openId) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenId(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId])

  // One place builds the address: view (day or week) + the date shown.
  const go = (v: 'day' | 'week', d: string) => {
    setOpenId(null)
    const q = new URLSearchParams()
    if (v === 'week') q.set('v', 'week')
    if (d !== today) q.set('d', d)
    if (bookFor) q.set('client', bookFor.id)
    const qs = q.toString()
    router.push(qs ? `/booking?${qs}` : '/booking')
  }
  const goTo = (d: string) => go('day', d)
  const weekStart = weekDays[0].ymd
  const weekEnd = weekDays[6].ymd
  const weekHasToday = today >= weekStart && today <= weekEnd

  // Swipe left = next day, right = previous day (ignored when mostly vertical, or inside the sheet).
  const touch = useRef<{ x: number; y: number } | null>(null)
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current; touch.current = null
    if (!s || openId) return
    const dx = e.changedTouches[0].clientX - s.x
    const dy = e.changedTouches[0].clientY - s.y
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (view === 'week') go('week', dx < 0 ? nextWeekYmd : prevWeekYmd)
    else goTo(dx < 0 ? nextYmd : prevYmd)
  }

  const barberName = (id: string | null) => barbers.find((b) => b.id === id)?.name ?? null
  const forBarber = useMemo(() => appts.filter((a) => !barberId || a.employee_id === barberId), [appts, barberId])
  const cancelledCount = forBarber.filter((a) => a.status === 'cancelled').length
  const visible = useMemo(
    () => forBarber.filter((a) => showCancelled || a.status !== 'cancelled').sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    [forBarber, showCancelled],
  )
  const active = forBarber.filter((a) => a.status !== 'cancelled').length
  const opened = appts.find((a) => a.id === openId) ?? null
  const postponing = appts.find((a) => a.id === postponeId) ?? null

  const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))
  const byDay = useMemo(() => {
    const m = new Map<string, AgendaAppointment[]>()
    for (const a of forBarber) {
      if (a.status === 'cancelled') continue
      const k = localYmd(new Date(a.starts_at), tz)
      m.set(k, [...(m.get(k) ?? []), a])
    }
    return m
  }, [forBarber, tz])
  const dayLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${ymd}T12:00:00Z`))
  const clientOf = (a: AgendaAppointment) => a.clients?.name ?? A.walkIn
  const summaryOf = (a: AgendaAppointment) => a.items_summary ?? a.services?.name ?? ''
  // SPEC 4.41: a visit with a pose says when the barber is free inside it (own line on the cards, readable on a phone).
  const poseText = (a: AgendaAppointment) => (a.pose_from && a.pose_until ? fmt(fr.booking.poseLine, { from: timeOf(a.pose_from), until: timeOf(a.pose_until) }) : '')

  // Absent / Annuler are one tap: keep a way back (banner, and "Rétablir" on the visit).
  const [undo, setUndo] = useState<{ appt: AgendaAppointment; text: string } | null>(null)
  async function setStatus(a: AgendaAppointment, status: string, closedAt?: string) {
    const before = appts
    working.current = true
    setBusy(true); setError(null)
    setAppts((l) => l.map((x) => (x.id === a.id ? { ...x, status } : x)))
    const { error: err } = await supabase.from('appointments').update(closedAt ? { status, closed_at: closedAt } : { status }).eq('id', a.id)
    setBusy(false); working.current = false
    if (err) { setAppts(before); setOpenId(null); setError(err.message?.includes('slot_already_booked') ? fr.today.restoreTaken : A.errorGeneric); return }
    setOpenId(null)
    setUndo(status === 'no_show' || status === 'cancelled'
      ? { appt: a, text: fmt(status === 'no_show' ? fr.today.markedAbsent : fr.today.markedCancelled, { name: clientOf(a) }) }
      : null)
    router.refresh()
  }

  // SPEC 4.19: "Malik a fini à quelle heure ?" when Terminé / Encaisser comes 15+ min after the planned end.
  const [endAsk, setEndAsk] = useState<{ appt: AgendaAppointment; action: 'finish' | 'charge'; at: number } | null>(null)
  function closeVisit(a: AgendaAppointment, action: 'finish' | 'charge') {
    const at = tapTime()
    if (needsEndTimeQuestion(a, at)) { setEndAsk({ appt: a, action, at }); return }
    if (action === 'finish') void setStatus(a, 'completed')
    else charge(a)
  }
  async function answerEnd(atIso: string) {
    const ask = endAsk
    if (!ask) return
    setEndAsk(null)
    if (ask.action === 'finish') { await setStatus(ask.appt, 'completed', atIso); return }
    const { error: err } = await supabase.from('appointments').update({ closed_at: atIso }).eq('id', ask.appt.id)
    if (err) { setError(A.errorGeneric); return }
    charge(ask.appt)
  }

  // ── absences (SPEC 4.20) ──────────────────────────────────────────────
  const [absenceOpen, setAbsenceOpen] = useState(false)
  const [postponeTarget, setPostponeTarget] = useState<PostponeTarget | null>(null)
  const dayAbsences = useMemo(() => absencesOn(ymd, tz, timeOff, barbers), [ymd, tz, timeOff, barbers])
  const shownAbsences = dayAbsences.filter((x) => !barberId || x.employeeId === null || x.employeeId === barberId)
  // Absences count as busy for "Nouveau RDV" free times, per barber.
  const busyWithAbsences = useMemo(() => [
    ...appts,
    ...barbers.flatMap((b) => absenceBusy(dayAbsences, b.id).map((r) => ({ ...r, status: 'confirmed', employee_id: b.id }))),
  ], [appts, barbers, dayAbsences])
  async function deleteAbsence(id: string) {
    if (!window.confirm(fr.absence.deleteConfirm)) return
    const { error: err } = await supabase.from('time_off').delete().eq('id', id)
    if (err) { setError(A.errorGeneric); return }
    router.refresh()
  }
  const absenceLabel = (x: (typeof dayAbsences)[number]) => {
    const name = x.employeeId ? shortName(barberName(x.employeeId) ?? '') : null
    const what = x.regular ? fmt(fr.absence.weeklyOff, { name: name ?? '' }) : name ? fmt(fr.absence.away, { name }) : fr.absence.shopClosed
    const when = x.allDay ? fr.absence.allDayLabel : `${timeOf(x.from)}–${timeOf(x.to)}`
    return { what, when }
  }

  // SPEC 4.37: Encaisser opens the sheet on this page (the full Caisse stays in Recettes).
  const [chargeId, setChargeId] = useState<string | null>(null)
  function charge(a: AgendaAppointment) {
    setOpenId(null)
    setError(null)
    setChargeId(a.id)
  }

  return (
    <div className="min-h-[60vh]" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <Header title={A.title} />
      <main className="p-4 pb-28 max-w-lg mx-auto space-y-3">
        {/* Jour / Semaine switch */}
        <div className="grid grid-cols-2 rounded-xl bg-gray-100 p-1" role="group">
          {(['day', 'week'] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v}
              onClick={() => { if (v !== view) go(v, v === 'week' ? ymd : (weekHasToday ? today : weekStart)) }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold ${view === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
              {v === 'day' ? A.viewDay : A.viewWeek}
            </button>
          ))}
        </div>

        {view === 'day' && (<>
        {/* Day navigation */}
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => goTo(prevYmd)} aria-label={A.prevDay}
            className="min-w-[48px] min-h-[48px] rounded-xl border border-gray-300 bg-white flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></button>
          <div className="flex-1 text-center">
            <div className="text-base font-bold text-gray-900 capitalize leading-tight">{dayLabel}</div>
            <div className="text-xs text-gray-500">{active === 1 ? A.countOne : fmt(A.count, { n: active })}</div>
          </div>
          <button type="button" onClick={() => goTo(nextYmd)} aria-label={A.nextDay}
            className="min-w-[48px] min-h-[48px] rounded-xl border border-gray-300 bg-white flex items-center justify-center"><ChevronRight className="w-5 h-5" /></button>
        </div>
        {ymd !== today && (
          <button type="button" onClick={() => goTo(today)} className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-white" style={{ background: '#0e0e0f' }}>{A.today}</button>
        )}
        </>)}

        {view === 'week' && (<>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => go('week', prevWeekYmd)} aria-label={A.prevWeek}
            className="min-w-[48px] min-h-[48px] rounded-xl border border-gray-300 bg-white flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></button>
          <div className="flex-1 text-center">
            <div className="text-base font-bold text-gray-900 leading-tight">{fmt(A.weekOf, { from: fmtDay(weekStart, { day: 'numeric', month: 'short' }), to: fmtDay(weekEnd, { day: 'numeric', month: 'short' }) })}</div>
          </div>
          <button type="button" onClick={() => go('week', nextWeekYmd)} aria-label={A.nextWeek}
            className="min-w-[48px] min-h-[48px] rounded-xl border border-gray-300 bg-white flex items-center justify-center"><ChevronRight className="w-5 h-5" /></button>
        </div>
        {!weekHasToday && (
          <button type="button" onClick={() => go('week', today)} className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-white" style={{ background: '#0e0e0f' }}>{A.thisWeek}</button>
        )}
        </>)}

        {/* Barber filter */}
        {barbers.length > 1 && (
          <div className="flex flex-wrap gap-2 pb-1" role="group">
            {[{ id: '', name: A.all }, ...barbers].map((b) => (
              <button key={b.id || 'all'} type="button" aria-pressed={barberId === b.id} onClick={() => setBarberId(b.id)}
                className={`shrink-0 min-h-[40px] px-4 rounded-full text-sm font-medium border ${barberId === b.id ? 'text-white border-transparent' : 'bg-white text-gray-700 border-gray-300'}`}
                style={barberId === b.id ? { background: '#0e0e0f' } : undefined} title={b.name}>{b.id ? shortName(b.name) : b.name}</button>
            ))}
          </div>
        )}

        {error && <div className="rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm p-3" role="alert">{error}</div>}
        {undo && (
          <div role="status" className="flex items-center gap-3 rounded-lg bg-[#0e0e0f] text-white px-3 py-2">
            <span className="min-w-0 flex-1 text-sm">{undo.text}</span>
            <button type="button" onClick={() => void setStatus(undo.appt, undo.appt.status)} className="shrink-0 min-h-[40px] px-3 rounded-md bg-white text-[#111] text-sm font-bold">{fr.today.undo}</button>
          </div>
        )}

        {/* Absences / closures of the day (SPEC 4.20) */}
        {view === 'day' && (
          <div className="space-y-2">
            {shownAbsences.map((x, i) => {
              const l = absenceLabel(x)
              return (
                <div key={x.id ?? `regular-${x.employeeId}-${i}`} className="flex items-center gap-3 rounded-xl border border-dashed border-gray-300 bg-gray-100 px-3 py-2.5 min-h-[52px]">
                  <CalendarOff className="w-5 h-5 shrink-0 text-gray-500" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-gray-800 truncate">{l.what}</div>
                    <div className="text-xs text-gray-500 truncate">{l.when}{x.note ? ` · ${x.note}` : ''}</div>
                  </div>
                  {x.id && (
                    <button type="button" onClick={() => void deleteAbsence(x.id!)} className="shrink-0 min-h-[40px] px-3 rounded-lg text-sm text-red-600">{fr.absence.delete}</button>
                  )}
                </div>
              )
            })}
            <button type="button" onClick={() => setAbsenceOpen(true)}
              className="w-full min-h-[44px] rounded-xl border border-gray-300 bg-white text-sm font-semibold text-gray-800 inline-flex items-center justify-center gap-2">
              <CalendarOff className="w-4 h-4" /> {fr.absence.button}
            </button>
          </div>
        )}

        {/* The week: one row per day, tap a day to open it */}
        {view === 'week' && (
          <ul className="space-y-2">
            {weekDays.map((w) => {
              const list = (byDay.get(w.ymd) ?? []).sort((a, b) => a.starts_at.localeCompare(b.starts_at))
              const isToday = w.ymd === today
              const shopOff = absencesOn(w.ymd, tz, timeOff, []).some((x) => x.employeeId === null && x.allDay)
              return (
                <li key={w.ymd}>
                  <button type="button" onClick={() => goTo(w.ymd)}
                    className={`w-full flex gap-3 p-3 text-left min-h-[64px] rounded-xl bg-white border ${isToday ? 'border-2' : 'border-gray-200'} ${w.closed && list.length === 0 ? 'opacity-60' : ''}`}
                    style={isToday ? { borderColor: accent } : undefined}>
                    <div className="w-14 shrink-0 text-center">
                      <div className="text-xs font-semibold text-gray-500 uppercase">{fmtDay(w.ymd, { weekday: 'short' }).replace('.', '')}</div>
                      <div className="text-xl font-extrabold text-gray-900 tabular-nums leading-tight">{fmtDay(w.ymd, { day: 'numeric' })}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      {list.length === 0 ? (
                        <div className="text-sm text-gray-400 pt-2">{w.closed || shopOff ? A.closed : A.free}</div>
                      ) : (
                        <>
                          <div className="text-sm font-semibold text-gray-900">{list.length === 1 ? A.countOne : fmt(A.count, { n: list.length })}</div>
                          <ul className="mt-0.5 space-y-0.5">
                            {list.slice(0, 3).map((a) => (
                              <li key={a.id} className="text-xs text-gray-600 truncate"><span className="tabular-nums font-medium">{timeOf(a.starts_at)}</span> {clientOf(a)}</li>
                            ))}
                          </ul>
                          {list.length > 3 && <div className="text-xs text-gray-400 mt-0.5">{fmt(A.more, { n: list.length - 3 })}</div>}
                        </>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 self-center text-gray-400" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {/* The day */}
        {view === 'day' && (visible.length === 0 ? (
          <div className="rounded-xl bg-white border border-gray-200 p-6 text-center">
            <div className="font-medium text-gray-900">{closed ? A.closed : ymd === today ? A.emptyToday : A.empty}</div>
          </div>
        ) : (
          <ul className="space-y-2">
            {visible.map((a) => {
              const late = isOverdue(a, now)
              const dim = ['completed', 'paid', 'cancelled', 'no_show'].includes(a.status)
              const label = late ? A.status.overdue : (A.status as Record<string, string>)[a.status] ?? a.status
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => setOpenId(a.id)}
                    className={`w-full flex items-center gap-3 p-3 text-left min-h-[64px] rounded-xl bg-white border ${late ? 'border-orange-300' : 'border-gray-200'} ${dim ? 'opacity-70' : ''}`}>
                    <div className="w-14 shrink-0">
                      <div className="text-base font-bold text-gray-900 tabular-nums">{timeOf(a.starts_at)}</div>
                      <div className="text-[11px] text-gray-400 tabular-nums">{timeOf(a.ends_at)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-gray-900 truncate">{clientOf(a)}{a.move_state === 'requested' && <span className="ml-2 text-xs font-bold text-amber-700">⇄ {fr.moves.badge}</span>}{a.recurring_id && <span className="ml-2 text-xs font-semibold text-gray-500">🔁 {fr.recurring.badge}</span>}{a.client_id && owed[a.client_id] > 0 && <span className="ml-2 text-xs font-bold text-orange-600">{fmt(fr.kridi.owes, { amount: money(owed[a.client_id]) })}</span>}</div>
                      <div className="text-xs text-gray-500 truncate">{summaryOf(a)}{!barberId && barberName(a.employee_id) ? ` · ${shortName(barberName(a.employee_id)!)}` : ''}</div>
                      {poseText(a) && <div className="text-xs font-medium text-teal-700" data-testid="pose-line">{poseText(a)}</div>}
                    </div>
                    <span className={`shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS_STYLE[late ? 'overdue' : a.status] ?? 'bg-gray-100 text-gray-700'}`}>{label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        ))}
        {view === 'day' && cancelledCount > 0 && (
          <button type="button" onClick={() => setShowCancelled((v) => !v)} className="min-h-[44px] text-sm text-gray-500 underline">
            {showCancelled ? A.hideCancelled : fmt(A.showCancelled, { n: cancelledCount })}
          </button>
        )}
      </main>

      {/* New appointment (day view only) */}
      {view === 'day' && !opened && !creating && !postponing && (
        <button type="button" onClick={() => setCreating(true)}
          className={`${FAB_POSITION} min-h-[56px] px-5 rounded-full text-white text-base font-bold shadow-xl inline-flex items-center gap-2`}
          style={{ background: '#0e0e0f' }}>
          <Plus className="w-5 h-5" /> {A.newAppt}
        </button>
      )}
      {bookFor && !creating && (
        <div className="fixed inset-x-3 bottom-40 z-30 flex items-center gap-2 rounded-xl border border-gray-300 bg-white p-3 shadow-lg">
          <p className="min-w-0 flex-1 text-sm text-gray-900">{fmt(A.create.bookingFor, { name: bookFor.name })}</p>
          <button type="button" onClick={() => router.replace('/booking')} aria-label={A.close} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-500"><X className="w-5 h-5" /></button>
        </div>
      )}

      {creating && (
        <NewAppointmentSheet
          initialClient={bookFor}
          business={business} ymd={ymd} today={today} barbers={barbers} services={services} hours={hours}
          dayAppts={busyWithAbsences} defaultBarberId={barberId} dayLabel={dayLabel}
          onClose={() => setCreating(false)}
          onCreated={() => { setCreating(false); if (bookFor) router.replace(ymd === today ? '/booking' : `/booking?d=${ymd}`); router.refresh() }}
        />
      )}

      {postponing && (
        <PostponeSheet
          appt={{ id: postponing.id, starts_at: postponing.starts_at, ends_at: postponing.ends_at, employee_id: postponing.employee_id, clientName: clientOf(postponing), clientPhone: postponing.clients?.phone }}
          ymdNow={today} timezone={tz} hours={hours} barbers={barbers}
          onClose={() => setPostponeId(null)}
          onDone={(d) => { setPostponeId(null); if (d === ymd) router.refresh(); else go('day', d) }}
        />
      )}

      {absenceOpen && (
        <AbsenceSheet business={{ id: business.id, name: business.name, slug: business.slug, timezone: tz }} ymd={ymd < today ? today : ymd}
          barbers={barbers} defaultBarberId={barberId} onClose={() => setAbsenceOpen(false)} onSaved={() => router.refresh()}
          onPostpone={(t) => setPostponeTarget(t)} />
      )}
      {postponeTarget && (
        <PostponeSheet appt={postponeTarget} ymdNow={today} timezone={tz} hours={hours} barbers={barbers}
          onClose={() => setPostponeTarget(null)}
          onDone={() => { setPostponeTarget(null); router.refresh() }} />
      )}

      {/* Appointment sheet */}
      {opened && (
        <div className="fixed inset-0 z-40 bg-black/50 flex items-end justify-center" onClick={() => setOpenId(null)}>
          <div role="dialog" aria-modal="true" aria-label={clientOf(opened)} onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto bg-white rounded-t-2xl p-4 space-y-4"
            style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-lg font-bold text-gray-900 truncate">{clientOf(opened)}</div>
                <div className="text-sm text-gray-500 tabular-nums capitalize">{dayLabel} · {timeOf(opened.starts_at)} – {timeOf(opened.ends_at)}</div>
              </div>
              <button type="button" onClick={() => setOpenId(null)} aria-label={A.close} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-500"><X className="w-6 h-6" /></button>
            </div>

            <dl className="rounded-xl border border-gray-200 divide-y divide-gray-100 text-sm">
              <Row label={A.service} value={[summaryOf(opened), poseText(opened)].filter(Boolean).join(' · ') || '—'} />
              {barberName(opened.employee_id) && <Row label={A.with} value={barberName(opened.employee_id)!} />}
              {opened.price != null && <Row label={A.price} value={money(Number(opened.price))} />}
              {opened.client_id && owed[opened.client_id] > 0 && <Row label={fr.kridi.balance} value={fmt(fr.kridi.owes, { amount: money(owed[opened.client_id]) })} />}
              {opened.clients?.phone && <Row label={A.phone} value={formatPhone(opened.clients.phone)} />}
              <Row label="" value={opened.source === 'online' ? A.online : A.manual} muted />
              {opened.notes && <Row label={A.notes} value={opened.notes} />}
            </dl>

            {opened.clients?.phone && (
              <div className="grid grid-cols-2 gap-2">
                <a href={`tel:${opened.clients.phone.replace(/[^\d+]/g, '')}`} className="min-h-[48px] rounded-xl border border-gray-300 flex items-center justify-center gap-2 text-sm font-semibold text-gray-800"><Phone className="w-4 h-4" />{A.call}</a>
                {whatsappNumber(opened.clients.phone) && waManual && (
                  <WaPicker phone={opened.clients.phone} name={opened.clients.name ?? ''} shop={business.name} timezone={tz}
                    startsAt={opened.starts_at} appointmentId={opened.id}
                    className="min-h-[48px] rounded-xl border border-gray-300 flex items-center justify-center gap-2 text-sm font-semibold text-gray-800" />
                )}
                {whatsappNumber(opened.clients.phone) && !waManual && (
                  <a href={`https://wa.me/${whatsappNumber(opened.clients.phone)}`} target="_blank" rel="noopener noreferrer" className="min-h-[48px] rounded-xl border border-gray-300 flex items-center justify-center gap-2 text-sm font-semibold text-gray-800"><MessageCircle className="w-4 h-4" />{A.whatsapp}</a>
                )}
              </div>
            )}

            {opened.move_state === 'requested' ? (
              <a href="/dashboard#deplacements" className="block rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-sm font-semibold text-amber-900">{fr.moves.heldNotice}</a>
            ) : (
            <div className="space-y-2">
              {['pending', 'confirmed'].includes(opened.status) && (
                <button type="button" disabled={busy} onClick={() => closeVisit(opened, 'finish')}
                  className="w-full min-h-[52px] rounded-xl text-base font-bold text-white disabled:opacity-50" style={{ background: '#0e0e0f' }}>{A.finish}</button>
              )}
              {!['paid', 'cancelled', 'no_show'].includes(opened.status) && (
                <button type="button" onClick={() => closeVisit(opened, 'charge')} className="w-full min-h-[52px] rounded-xl border-2 text-base font-bold text-gray-900" style={{ borderColor: accent }}>{A.charge}</button>
              )}
              {/* Loyal client (SPEC 4.22): Reporter / Annuler change this visit only; this changes the rhythm. */}
              {opened.recurring_id && ['pending', 'confirmed'].includes(opened.status) && (
                <div className="rounded-xl border border-gray-200 p-3 space-y-2">
                  <p className="text-xs text-gray-500">🔁 {fr.recurring.badge} · {fr.recurring.onlyThisTime}</p>
                  <button type="button" onClick={() => router.push(`/crm?view=fideles&edit=${opened.recurring_id}&from=${opened.occurrence_date ?? ''}`)}
                    className="w-full min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-gray-800">{fr.recurring.allFollowing}</button>
                </div>
              )}
              {['pending', 'confirmed'].includes(opened.status) && (
                <button type="button" disabled={busy} onClick={() => { setPostponeId(opened.id); setOpenId(null) }}
                  className="w-full min-h-[48px] rounded-xl border border-gray-300 text-sm font-semibold text-gray-800 disabled:opacity-50">{A.postpone.button}</button>
              )}
              {(opened.status === 'no_show' || opened.status === 'cancelled') && (
                <button type="button" disabled={busy} onClick={() => void setStatus(opened, 'confirmed')} className="w-full min-h-[48px] rounded-xl border border-gray-300 text-sm font-semibold text-gray-800 disabled:opacity-50">{fr.today.restore}</button>
              )}
              {opened.status === 'pending' && (
                <button type="button" disabled={busy} onClick={() => void setStatus(opened, 'confirmed')} className="w-full min-h-[48px] rounded-xl border border-gray-300 text-sm font-semibold text-gray-800 disabled:opacity-50">{A.confirm}</button>
              )}
              {['pending', 'confirmed'].includes(opened.status) && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={busy} onClick={() => void setStatus(opened, 'no_show')} className="min-h-[48px] rounded-xl text-sm font-medium text-gray-700 bg-gray-100 disabled:opacity-50">{A.noShow}</button>
                  <button type="button" disabled={busy} onClick={() => void setStatus(opened, 'cancelled')} className="min-h-[48px] rounded-xl text-sm font-medium text-red-700 bg-red-50 disabled:opacity-50">{A.cancel}</button>
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      )}
      {chargeId && (
        <ChargeSheet appointmentId={chargeId} money={money} timeOf={(iso) => `${formatInBusinessTimezone(iso, tz, 'date', 'fr')} · ${timeOf(iso)}`}
          onClose={() => setChargeId(null)}
          onPaid={() => { const id = chargeId; setChargeId(null); setAppts((l) => l.map((x) => (x.id === id ? { ...x, status: 'paid' } : x))); router.refresh() }} />
      )}
      {endAsk && (
        <EndTimeSheet clientName={clientOf(endAsk.appt)} endsAt={endAsk.appt.ends_at} nowMs={endAsk.at} timezone={tz}
          onPick={(at) => void answerEnd(at)} onClose={() => setEndAsk(null)} />
      )}
    </div>
  )
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-2.5">
      <dt className="text-gray-500 shrink-0">{label}</dt>
      <dd className={`text-right ${muted ? 'text-gray-400 text-xs w-full text-left' : 'font-medium text-gray-900'}`}>{value}</dd>
    </div>
  )
}
