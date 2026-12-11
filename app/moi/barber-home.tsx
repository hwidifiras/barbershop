'use client'

// The barber's phone screen (SPEC 4.24): his day, Terminé / Encaisser / Absent, a client without booking,
// and what the owner switched on. Every change goes through app/moi/actions.ts, which checks the rights.

import { WaPicker } from '@/components/barbershop/wa-picker'
import { WaListCard, type WaListRow } from '@/components/barbershop/wa-list-card'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, LogOut, Plus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { previewSelection, toggleAddOn, type CartService } from '@/lib/barbershop-cart'
import { needsEndTimeQuestion } from '@/lib/barbershop-delay'
import { EndTimeSheet } from '@/components/barbershop/end-time-sheet'
import { PushCard } from '@/components/settings/push-card'
import { AlertsBell } from '@/components/barbershop/alerts-bell'
import { DoneNotice } from '@/components/barbershop/done-notice'
import { splitPayment } from '@/lib/kridi'
import { formatCurrency } from '@/lib/utils'
import { formatPhone, whatsappNumber } from '@/lib/phone'
import type { Rights } from '@/lib/barber-access'
import { fr, fmt } from '@/lib/barbershop-fr'
import { ClosePopup } from '@/components/barbershop/close-popup'
import { addOwnAbsence, addVisit, chargeVisit, collectKridi, deleteOwnAbsence, moveVisit, setVisitStatus, type ActionResult } from './actions'

const M = fr.moi
const T = fr.today

export interface MyVisit {
  id: string; starts_at: string; ends_at: string; status: string; price: number | null; items_summary: string | null
  pose_from?: string | null; pose_until?: string | null
  client_id: string | null; clients: { name: string; phone: string | null } | null; services: { name: string } | null
}
interface Service { id: string; name: string; price: number; duration_min: number; kind: string | null; bookable_alone: boolean | null; includes: string[]; exclusive_group: string | null }

type Sheet =
  | { type: 'pay'; visit: MyVisit }
  | { type: 'move'; visit: MyVisit }
  | { type: 'new'; planned: boolean }
  | { type: 'kridi'; visit: MyVisit }
  | { type: 'end'; visit: MyVisit; action: 'finish' | 'charge'; at: number }

/** Time of a tap (event handlers only). */
const tapTime = () => Date.now()

export function BarberHome({ closePopup = false, openClose = null, business, barberName, rights, accent, ymd, today, prev, next, visits, services, owed, takings, absences, wa = null }: {
  /** SPEC 4.33: pop-up switched on in Réglages → Salon (off by default). */
  closePopup?: boolean
  /** SPEC 4.35: tapped "Ce client a terminé ?" (/n/<id> → /moi?close=<visit>): opens the closing question once. */
  openClose?: string | null
  business: { name: string; currency: string; timezone: string }
  barberName: string
  rights: Rights
  accent: string
  ymd: string
  today: string
  prev: string
  next: string
  visits: MyVisit[]
  services: Service[]
  owed: Record<string, number>
  takings: { today: number; week: number; month: number; sales: number } | null
  absences: { id: string; starts_at: string; ends_at: string }[]
  /** SPEC 4.43: manual WhatsApp (shop setting), with this barber's own bookings to confirm and tomorrow's reminders. */
  wa?: { confirm: WaListRow[]; confirmed: string[]; reminders: WaListRow[]; reminded: string[] } | null
}) {
  const router = useRouter()
  const tz = business.timezone
  const money = (n: number) => formatCurrency(n, business.currency, 'fr-FR')
  const time = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const when = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const dayLabel = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${ymd}T12:00:00Z`))

  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Keep the day up to date (online bookings), without reloading the page.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh() }
    const poll = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', refresh) }
  }, [router])

  async function run(action: () => Promise<ActionResult>) {
    setBusy(true); setError(null)
    const r = await action().catch(() => ({ ok: false as const, error: 'failed' as const }))
    setBusy(false)
    if (!r.ok) { setError(M.errors[r.error]); return false }
    setSheet(null)
    router.refresh()
    return true
  }

  function close(visit: MyVisit, action: 'finish' | 'charge') {
    const at = tapTime()
    if (needsEndTimeQuestion(visit, at)) { setSheet({ type: 'end', visit, action, at }); return }
    if (action === 'finish') void run(() => setVisitStatus(visit.id, 'completed'))
    else setSheet({ type: 'pay', visit })
  }

  // Only while the visit is still open: if it was closed meanwhile, nothing opens (the list shows it closed).
  const handledClose = useRef<string | null>(null)
  useEffect(() => {
    if (!openClose || handledClose.current === openClose) return
    const v = visits.find((x) => x.id === openClose && (x.status === 'pending' || x.status === 'confirmed'))
    handledClose.current = openClose
    if (v) queueMicrotask(() => close(v, 'charge'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openClose, visits])

  const nameOf = (v: MyVisit) => v.clients?.name ?? T.walkInClient
  const primary = 'min-h-[48px] rounded-xl text-sm font-bold disabled:opacity-50'
  const secondary = 'min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-gray-800 disabled:opacity-50'

  return (
    <div style={{ '--accent': accent } as React.CSSProperties} className="min-h-dvh bg-gray-50">
      <header className="bg-[#0e0e0f] text-white px-4 py-3 flex items-center gap-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold truncate">{business.name}</div>
          <div className="text-xs text-white/60 truncate">{barberName}</div>
        </div>
        <AlertsBell dark />
        <button type="button" aria-label={M.signOut} className="p-2 text-white/70"
          onClick={async () => { await createClient().auth.signOut(); router.push('/login'); router.refresh() }}><LogOut className="w-5 h-5" /></button>
      </header>

      <DoneNotice />
      <main className="max-w-lg mx-auto p-4 pb-28 space-y-3">
        {error && !sheet && <p role="alert" className="text-sm rounded-lg border border-red-200 bg-red-50 text-red-700 px-3 py-2">{error}</p>}

        {takings && (
          <section className="rounded-xl bg-white border border-gray-200 p-3">
            <h2 className="text-sm font-semibold text-gray-900">{M.takings}</h2>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              {([[M.today, takings.today], [M.week, takings.week], [M.month, takings.month]] as const).map(([label, value]) => (
                <div key={label}><div className="text-base font-bold tabular-nums">{money(value)}</div><div className="text-xs text-gray-500">{label}</div></div>
              ))}
            </div>
            <div className="mt-1 text-xs text-gray-500 text-center">{fmt(M.sales, { n: takings.sales })} · {M.today}</div>
          </section>
        )}

        {wa && ymd === today && (
          <>
            <WaListCard kind="confirm" testId="wa-confirm-card" rows={wa.confirm} doneIds={wa.confirmed} shop={business.name} timezone={business.timezone} />
            <WaListCard kind="reminder" testId="wa-reminder-card" rows={wa.reminders} doneIds={wa.reminded} shop={business.name} timezone={business.timezone} />
          </>
        )}

        <div className="flex items-center gap-2">
          <Link href={`/moi?d=${prev}`} aria-label={M.prev} className="min-w-[48px] min-h-[48px] rounded-xl border border-gray-300 bg-white flex items-center justify-center"><ChevronLeft className="w-5 h-5" /></Link>
          <div className="flex-1 text-center text-base font-bold text-gray-900 capitalize">{dayLabel}</div>
          <Link href={`/moi?d=${next}`} aria-label={M.next} className="min-w-[48px] min-h-[48px] rounded-xl border border-gray-300 bg-white flex items-center justify-center"><ChevronRight className="w-5 h-5" /></Link>
        </div>
        {ymd !== today && <Link href="/moi" className="block text-center min-h-[44px] leading-[44px] rounded-xl bg-[#0e0e0f] text-white text-sm font-semibold">{M.backToday}</Link>}

        {visits.length === 0 && <p className="rounded-xl bg-white border border-gray-200 p-4 text-sm text-gray-600 text-center">{M.empty}</p>}
        {visits.map((v) => {
          const open = v.status === 'pending' || v.status === 'confirmed'
          const phone = v.clients?.phone ?? null
          const waNum = whatsappNumber(phone)
          const debt = v.client_id ? owed[v.client_id] : undefined
          return (
            <article key={v.id} className={`rounded-xl bg-white border border-gray-200 p-3 ${v.status === 'cancelled' || v.status === 'no_show' ? 'opacity-70' : ''}`}>
              <div className="flex items-center gap-3">
                <div className="w-14 shrink-0 text-base font-bold tabular-nums">{time(v.starts_at)}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-gray-900 truncate">{nameOf(v)}</div>
                  <div className="text-xs text-gray-500 truncate">{v.items_summary ?? v.services?.name ?? ''}{v.price != null ? ` · ${money(Number(v.price))}` : ''}</div>
                  {v.pose_from && v.pose_until && <div className="text-xs font-medium text-teal-700">{fmt(fr.booking.poseLine, { from: time(v.pose_from), until: time(v.pose_until) })}</div>}
                </div>
                <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-gray-100 text-gray-700">{(T.status as Record<string, string>)[v.status] ?? v.status}</span>
              </div>
              {debt !== undefined && (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-orange-600">{fmt(M.owes, { amount: money(debt) })}</span>
                  <button type="button" onClick={() => { setError(null); setSheet({ type: 'kridi', visit: v }) }} className={`${secondary} px-3`}>{M.collect}</button>
                </div>
              )}
              {phone && (open || v.status === 'completed') && (
                <div className="mt-2 text-sm flex gap-4">
                  <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="underline text-gray-700">{formatPhone(phone)}</a>
                  {waNum && !wa && <a href={`https://wa.me/${waNum}`} target="_blank" rel="noopener noreferrer" className="underline text-green-700">WhatsApp</a>}
                  {waNum && wa && (
                    <WaPicker phone={phone} name={nameOf(v)} shop={business.name} timezone={business.timezone} startsAt={v.starts_at}
                      appointmentId={v.id} className="underline text-green-700">WhatsApp</WaPicker>
                  )}
                </div>
              )}
              {(open || v.status === 'completed') && (
                <div className={`mt-2 grid gap-2 ${open ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {open && <button type="button" disabled={busy} onClick={() => close(v, 'finish')} className={`${primary} bg-[#0e0e0f] text-white`}>{T.finish}</button>}
                  <button type="button" disabled={busy} onClick={() => close(v, 'charge')} className={`${primary} bg-[var(--accent)] text-[#111]`}>{M.charge}</button>
                </div>
              )}
              {open && (
                <div className={`mt-2 grid gap-2 ${rights.manage_bookings ? 'grid-cols-3' : 'grid-cols-1'}`}>
                  <button type="button" disabled={busy} onClick={() => void run(() => setVisitStatus(v.id, 'no_show'))} className={secondary}>{T.noShow}</button>
                  {rights.manage_bookings && <button type="button" onClick={() => { setError(null); setSheet({ type: 'move', visit: v }) }} className={secondary}>{M.postpone}</button>}
                  {rights.manage_bookings && <button type="button" disabled={busy} onClick={() => { if (window.confirm(M.confirmCancel)) void run(() => setVisitStatus(v.id, 'cancelled')) }} className={`${secondary} text-red-600`}>{M.cancelVisit}</button>}
                </div>
              )}
              {(v.status === 'no_show' || (v.status === 'cancelled' && rights.manage_bookings)) && (
                <button type="button" disabled={busy} onClick={() => void run(() => setVisitStatus(v.id, 'confirmed'))} className={`${secondary} mt-2 w-full`}>{T.restore}</button>
              )}
            </article>
          )
        })}

        {rights.manage_bookings && (
          <button type="button" onClick={() => { setError(null); setSheet({ type: 'new', planned: true }) }} className={`${secondary} w-full bg-white`}>{M.book}</button>
        )}

        {rights.own_absences && <Absences absences={absences} today={today} busy={busy} when={when} run={run} />}

        <PushCard />
      </main>

      <button type="button" onClick={() => { setError(null); setSheet({ type: 'new', planned: false }) }}
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 inline-flex items-center gap-2 h-14 px-5 rounded-full bg-[var(--accent)] text-[#111] font-bold shadow-xl">
        <Plus className="w-5 h-5" /> {M.walkIn}
      </button>

      {/* SPEC 4.33: "Ce client a terminé ?" once a visit's time is over; hidden while another sheet is open. */}
      <ClosePopup active={closePopup && ymd === today && !sheet} busy={busy} timezone={tz}
        visits={visits.map((v) => ({ id: v.id, status: v.status, starts_at: v.starts_at, ends_at: v.ends_at, client: nameOf(v) }))}
        onFinish={(id) => { const v = visits.find((x) => x.id === id); if (v) close(v, 'finish') }}
        onCharge={(id) => { const v = visits.find((x) => x.id === id); if (v) close(v, 'charge') }} />

      {sheet?.type === 'end' && (
        <EndTimeSheet clientName={nameOf(sheet.visit)} endsAt={sheet.visit.ends_at} nowMs={sheet.at} timezone={tz}
          onClose={() => setSheet(null)}
          onPick={(atIso) => {
            const { visit, action } = sheet
            // The real end time is saved first; Encaisser then opens the payment.
            void run(() => setVisitStatus(visit.id, 'completed', atIso))
              .then((ok) => { if (ok && action === 'charge') setSheet({ type: 'pay', visit: { ...visit, status: 'completed' } }) })
          }} />
      )}
      {sheet && sheet.type !== 'end' && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/60" onClick={() => setSheet(null)} />
          <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                {sheet.type === 'new' ? (sheet.planned ? M.book : M.walkIn) : sheet.type === 'move' ? M.postpone : sheet.type === 'kridi' ? M.collect : M.charge}
              </h2>
              <button type="button" onClick={() => setSheet(null)} aria-label={M.cancel} className="p-2 -mr-2 text-gray-500"><X className="w-5 h-5" /></button>
            </div>
            {sheet.type === 'pay' && <Pay visit={sheet.visit} kridi={rights.kridi} money={money} busy={busy} onSubmit={(received) => void run(() => chargeVisit(sheet.visit.id, received))} />}
            {sheet.type === 'kridi' && <Amount busy={busy} onSubmit={(amount) => void run(() => collectKridi(sheet.visit.id, amount))} />}
            {sheet.type === 'move' && <Move today={today} busy={busy} onSubmit={(d, t) => void run(() => moveVisit(sheet.visit.id, d, t))} />}
            {sheet.type === 'new' && <NewVisit planned={sheet.planned} today={today} defaultDate={ymd < today ? today : ymd} services={services} money={money} busy={busy} onSubmit={(input) => void run(() => addVisit(input))} />}
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          </div>
        </div>
      )}
    </div>
  )
}

const field = 'mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base bg-white'
const submit = 'w-full min-h-[52px] rounded-xl bg-[#0e0e0f] text-white text-base font-bold disabled:opacity-40'
const caption = 'text-xs font-semibold text-gray-500'

function Pay({ visit, kridi, money, busy, onSubmit }: { visit: MyVisit; kridi: boolean; money: (n: number) => string; busy: boolean; onSubmit: (received: string) => void }) {
  const [received, setReceived] = useState('')
  const total = Number(visit.price ?? 0)
  const canKridi = kridi && !!visit.clients?.name && !!visit.clients.phone
  const split = splitPayment(total, canKridi ? received : '')
  return (
    <>
      <p className="text-sm text-gray-600">{visit.items_summary ?? visit.services?.name}</p>
      <p className="text-2xl font-bold tabular-nums">{fmt(M.total, { price: money(total) })}</p>
      {canKridi && (
        <label className="block"><span className={caption}>{M.received}</span>
          <input inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} className={field} />
        </label>
      )}
      {split.kridi > 0 && <p className="text-sm font-semibold text-orange-600">{money(split.kridi)} · {M.kridiRest}</p>}
      <button type="button" disabled={busy} onClick={() => onSubmit(canKridi ? received : '')} className={submit}>{M.charge} · {money(split.received)}</button>
    </>
  )
}

function Amount({ busy, onSubmit }: { busy: boolean; onSubmit: (amount: string) => void }) {
  const [amount, setAmount] = useState('')
  return (
    <>
      <label className="block"><span className={caption}>{M.amount}</span>
        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
      </label>
      <button type="button" disabled={busy || !amount} onClick={() => onSubmit(amount)} className={submit}>{M.save}</button>
    </>
  )
}

function Move({ today, busy, onSubmit }: { today: string; busy: boolean; onSubmit: (date: string, time: string) => void }) {
  const [date, setDate] = useState(today)
  const [at, setAt] = useState('')
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className={caption}>{M.date}</span><input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={field} /></label>
        <label className="block"><span className={caption}>{M.time}</span><input type="time" step={900} value={at} onChange={(e) => setAt(e.target.value)} className={field} /></label>
      </div>
      <button type="button" disabled={busy || !at} onClick={() => onSubmit(date, at)} className={submit}>{M.save}</button>
    </>
  )
}

function NewVisit({ planned, today, defaultDate, services, money, busy, onSubmit }: {
  planned: boolean; today: string; defaultDate: string; services: Service[]; money: (n: number) => string; busy: boolean
  onSubmit: (input: { serviceId: string; extras: string[]; name: string; phone: string; date?: string; time?: string }) => void
}) {
  const cart: CartService[] = services.map((s) => ({
    id: s.id, name: s.name, price: s.price, duration_min: s.duration_min, kind: s.kind === 'supplement' ? 'supplement' : 'main',
    bookable_alone: !!s.bookable_alone, bookable_online: true, is_active: true, includes: s.includes, exclusive_group: s.exclusive_group,
  }))
  const mains = cart.filter((s) => s.kind === 'main' || s.bookable_alone)
  const [serviceId, setServiceId] = useState('')
  const [extras, setExtras] = useState<string[]>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [date, setDate] = useState(defaultDate)
  const [at, setAt] = useState('')
  const service = cart.find((s) => s.id === serviceId) ?? null
  const blocked = new Set(service?.includes ?? [])
  const supplements = service?.kind === 'main' ? cart.filter((s) => s.kind === 'supplement' && !blocked.has(s.id)) : []
  const totals = previewSelection({ service, offer: null, services: cart, extras: extras.map((id) => cart.find((s) => s.id === id)).filter((s): s is CartService => !!s) })
  const chip = (on: boolean) => `min-h-[40px] px-4 rounded-full text-sm font-medium border ${on ? 'bg-[#0e0e0f] text-white border-transparent' : 'bg-white text-gray-700 border-gray-300'}`
  return (
    <>
      <div><div className={`${caption} mb-1`}>{M.service}</div>
        <div className="flex flex-wrap gap-2">{(mains.length ? mains : cart).map((s) => (
          <button key={s.id} type="button" aria-pressed={serviceId === s.id} className={chip(serviceId === s.id)} onClick={() => { setServiceId(s.id); setExtras([]) }}>{s.name}</button>
        ))}</div>
      </div>
      {supplements.length > 0 && (
        <div><div className={`${caption} mb-1`}>{M.extras}</div>
          <div className="flex flex-wrap gap-2">{supplements.map((s) => (
            <button key={s.id} type="button" aria-pressed={extras.includes(s.id)} className={chip(extras.includes(s.id))} onClick={() => setExtras((x) => toggleAddOn(x, s.id, cart, blocked))}>{s.name}</button>
          ))}</div>
        </div>
      )}
      {planned && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className={caption}>{M.date}</span><input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={field} /></label>
          <label className="block"><span className={caption}>{M.time}</span><input type="time" step={900} value={at} onChange={(e) => setAt(e.target.value)} className={field} /></label>
        </div>
      )}
      <label className="block"><span className={caption}>{M.name}</span><input value={name} onChange={(e) => setName(e.target.value)} className={field} autoComplete="off" /></label>
      <label className="block"><span className={caption}>{M.phone}</span><input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={field} autoComplete="off" /></label>
      {service && <p className="text-sm text-gray-700">{totals.summary} · <b>{money(totals.totalPrice)}</b> · {totals.totalDuration} min</p>}
      <button type="button" disabled={busy || !service || (planned && !at)} className={submit}
        onClick={() => onSubmit({ serviceId, extras, name, phone, ...(planned ? { date, time: at } : {}) })}>{M.save}</button>
    </>
  )
}

function Absences({ absences, today, busy, when, run }: {
  absences: { id: string; starts_at: string; ends_at: string }[]; today: string; busy: boolean
  when: (iso: string) => string; run: (a: () => Promise<ActionResult>) => Promise<boolean>
}) {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [allDay, setAllDay] = useState(true)
  const [startTime, setStartTime] = useState('14:00')
  const [endTime, setEndTime] = useState('17:00')
  return (
    <details className="rounded-xl bg-white border border-gray-200 p-3">
      <summary className="min-h-[40px] cursor-pointer text-sm font-semibold text-gray-900">{M.absences}</summary>
      <ul className="mt-2 space-y-1">
        {absences.length === 0 && <li className="text-sm text-gray-500">{M.noAbsence}</li>}
        {absences.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="min-w-0 truncate">{when(a.starts_at)} → {when(a.ends_at)}</span>
            <button type="button" disabled={busy} className="min-h-[40px] px-2 text-red-600" onClick={() => void run(() => deleteOwnAbsence(a.id))}>{M.remove}</button>
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="block"><span className={caption}>{M.from}</span><input type="date" min={today} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value) }} className={field} /></label>
        <label className="block"><span className={caption}>{M.to}</span><input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
      </div>
      {from === to && (
        <label className="mt-2 flex items-center justify-between min-h-[44px] text-sm">
          {M.allDay}<input type="checkbox" className="w-6 h-6" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
        </label>
      )}
      {from === to && !allDay && (
        <div className="grid grid-cols-2 gap-2">
          <input type="time" step={900} value={startTime} onChange={(e) => setStartTime(e.target.value)} className={field} />
          <input type="time" step={900} value={endTime} onChange={(e) => setEndTime(e.target.value)} className={field} />
        </div>
      )}
      <button type="button" disabled={busy} className={`${submit} mt-2`} onClick={() => void run(() => addOwnAbsence({ from, to, allDay, startTime, endTime }))}>{M.addAbsence}</button>
    </details>
  )
}
