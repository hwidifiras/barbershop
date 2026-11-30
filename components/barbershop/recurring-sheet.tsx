'use client'

// "Rendez-vous fixe" for a loyal client (docs/barbershop-mode/SPEC.md 4.22): create, or change from a date on
// (this date and all following). The database books the visits; dates it cannot book are listed "À replacer".

import { useEffect, useMemo, useState } from 'react'
import { Loader2, MessageCircle, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { previewSelection, toggleAddOn, type CartService } from '@/lib/barbershop-cart'
import { addDaysYmd } from '@/lib/barbershop-today'
import { describeRhythm, intervalDays, recurringMessage, RECURRING_WHATSAPP_ENABLED, unitOf, type RhythmUnit } from '@/lib/barbershop-recurring'
import { clearFuture, generate } from '@/lib/barbershop-recurring-actions'
import { reminderUrl } from '@/lib/barbershop-reminders'
import { shortName } from '@/lib/barbershop-name'
import { fr, fmt } from '@/lib/barbershop-fr'

const R = fr.recurring

export interface RhythmService { id: string; name: string; price: number; duration_min: number; kind: string; bookable_alone: boolean; includes: string[]; exclusive_group: string | null }
export interface Rhythm {
  id: string; service_id: string; employee_id: string; lines: { service_id: string }[]
  start_time: string; anchor_date: string; interval_days: number; horizon_weeks: number; ends_on: string | null
}

export function RecurringSheet({ business, client, services, barbers, today, existing, fromDate, onClose, onSaved }: {
  business: { id: string; name: string }
  client: { id: string; name: string; phone: string | null }
  services: RhythmService[]
  barbers: { id: string; name: string }[]
  today: string
  existing?: Rhythm | null
  /** Editing: first date the change applies to. */
  fromDate?: string
  onClose: () => void
  onSaved: () => void
}) {
  const db = useMemo(() => createClient(), [])
  const cart: CartService[] = useMemo(() => services.map((s) => ({
    id: s.id, name: s.name, price: Number(s.price), duration_min: s.duration_min,
    kind: s.kind === 'supplement' ? 'supplement' : 'main', bookable_alone: s.bookable_alone,
    bookable_online: true, is_active: true, includes: s.includes ?? [], exclusive_group: s.exclusive_group ?? null,
  })), [services])
  const mains = useMemo(() => {
    const own = cart.filter((s) => s.kind === 'main' || s.bookable_alone)
    return own.length ? own : cart
  }, [cart])
  const initial = existing ? unitOf(existing.interval_days) : { every: 1, unit: 'weeks' as RhythmUnit }

  const [serviceId, setServiceId] = useState(existing?.service_id ?? '')
  const [extras, setExtras] = useState<string[]>(existing ? existing.lines.map((l) => l.service_id).filter((id) => id !== existing.service_id) : [])
  const [barberId, setBarberId] = useState(existing?.employee_id ?? (barbers.length === 1 ? barbers[0].id : ''))
  const [every, setEvery] = useState(initial.every)
  const [unit, setUnit] = useState<RhythmUnit>(initial.unit)
  const [time, setTime] = useState(existing?.start_time.slice(0, 5) ?? '10:00')
  const [date, setDate] = useState(fromDate ?? addDaysYmd(today, 1))
  const [endsOn, setEndsOn] = useState(existing?.ends_on ?? '')
  const [horizon, setHorizon] = useState(existing?.horizon_weeks ?? 4)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ rhythm: string; skipped: boolean } | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const svc = cart.find((s) => s.id === serviceId) ?? null
  const blocked = new Set(svc?.includes ?? [])
  const supplements = svc && svc.kind === 'main' ? cart.filter((s) => s.kind === 'supplement') : []
  const totals = previewSelection({ service: svc, offer: null, services: cart, extras: extras.map((id) => cart.find((s) => s.id === id)).filter((s): s is CartService => !!s) })

  async function save() {
    const days = intervalDays(every, unit)
    if (!svc || !barberId || !date || !time || !(days >= 1 && days <= 120)) { setError(R.errorMissing); return }
    setSaving(true); setError(null)
    const row = {
      service_id: svc.id, employee_id: barberId,
      lines: totals.lines.map((l) => ({ service_id: l.service_id, name: l.name, price: l.price, duration_min: l.duration_min })),
      items_summary: totals.lines.length > 1 ? totals.summary : null,
      price: totals.totalPrice, duration_min: totals.totalDuration,
      start_time: time, anchor_date: date, interval_days: days, horizon_weeks: horizon, ends_on: endsOn || null,
    }
    let id = existing?.id ?? null
    if (id) {
      const { error: err } = await db.from('recurring_bookings').update(row).eq('id', id)
      if (err || !(await clearFuture(db, id, date))) { setSaving(false); setError(R.errorSave); return }
    } else {
      const { data, error: err } = await db.from('recurring_bookings').insert({ ...row, business_id: business.id, client_id: client.id }).select('id').single()
      if (err || !data) { setSaving(false); setError(R.errorSave); return }
      id = data.id
    }
    const ok = await generate(db, id)
    const { data: skips } = await db.from('recurring_skips').select('occurrence_date').eq('recurring_id', id).eq('resolved', false).limit(1)
    setSaving(false)
    if (!ok) { setError(R.errorSave); onSaved(); return }
    setDone({ rhythm: describeRhythm(date, days, time), skipped: !!skips?.length })
    onSaved()
  }

  const chip = (on: boolean) => `min-h-[40px] px-4 rounded-full text-sm font-medium border ${on ? 'bg-[#0e0e0f] text-white border-transparent' : 'bg-white text-gray-700 border-gray-300'}`
  const field = 'mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base bg-white'
  const label = 'text-xs font-semibold text-gray-500'
  const url = RECURRING_WHATSAPP_ENABLED && done
    ? reminderUrl(client.phone, recurringMessage({ name: client.name, rhythm: done.rhythm, shop: business.name }))
    : null

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={existing ? R.editTitle : R.title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-900 truncate">{existing ? R.editTitle : R.title} · {client.name}</h2>
          <button type="button" onClick={onClose} aria-label={fr.nav.close} className="p-2 -mr-2 rounded-lg text-gray-500"><X className="w-5 h-5" /></button>
        </div>

        {done ? (
          <div className="mt-3 space-y-3">
            <p className="text-sm font-semibold text-green-700">{R.saved}</p>
            <p className="text-sm text-gray-700">{fmt(R.savedSummary, { rhythm: done.rhythm })}</p>
            {done.skipped && <p className="text-sm text-orange-700">{R.skippedNote}</p>}
            {url && <a href={url} target="_blank" rel="noopener noreferrer" className="w-full min-h-[48px] rounded-xl border border-green-600 text-green-700 text-sm font-semibold inline-flex items-center justify-center gap-2"><MessageCircle className="w-4 h-4" />{R.whatsapp}</a>}
            <button type="button" onClick={onClose} className="w-full min-h-[48px] rounded-xl bg-[#0e0e0f] text-white font-bold">{R.done}</button>
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <label className="block"><span className={label}>{R.service}</span>
              <select value={serviceId} onChange={(e) => { setServiceId(e.target.value); setExtras([]) }} className={field}>
                <option value="">—</option>
                {mains.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            {supplements.length > 0 && (
              <div><div className={`${label} mb-2`}>{R.extras}</div>
                <div className="flex flex-wrap gap-2">
                  {supplements.filter((s) => !blocked.has(s.id)).map((s) => (
                    <button key={s.id} type="button" aria-pressed={extras.includes(s.id)} className={chip(extras.includes(s.id))}
                      onClick={() => setExtras((x) => toggleAddOn(x, s.id, cart, blocked))}>{s.name}</button>
                  ))}
                </div>
              </div>
            )}
            <div><div className={`${label} mb-2`}>{R.barber}</div>
              <div className="flex flex-wrap gap-2">
                {barbers.map((b) => <button key={b.id} type="button" aria-pressed={barberId === b.id} className={chip(barberId === b.id)} onClick={() => setBarberId(b.id)}>{shortName(b.name)}</button>)}
              </div>
            </div>
            <div className="grid grid-cols-[1fr_2fr] gap-3">
              <label className="block"><span className={label}>{R.every}</span>
                <input type="number" min={1} max={unit === 'weeks' ? 17 : 120} value={every} onChange={(e) => setEvery(Number(e.target.value))} className={field} />
              </label>
              <label className="block"><span className={label}>&nbsp;</span>
                <select value={unit} onChange={(e) => setUnit(e.target.value as RhythmUnit)} className={field}>
                  <option value="weeks">{R.weeks}</option>
                  <option value="days">{R.days}</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className={label}>{existing ? R.changeFrom : R.startDate}</span>
                <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
              </label>
              <label className="block"><span className={label}>{R.time}</span>
                <input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} className={field} />
              </label>
              <label className="block"><span className={label}>{R.horizon}</span>
                <select value={horizon} onChange={(e) => setHorizon(Number(e.target.value))} className={field}>
                  {[2, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{fmt(R.horizonWeeks, { n })}</option>)}
                </select>
              </label>
              <label className="block"><span className={label}>{R.endDate}</span>
                <input type="date" min={date} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={field} />
              </label>
            </div>
            <p className="text-xs text-gray-500">{R.horizonHint}</p>
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button type="button" disabled={saving} onClick={() => void save()}
              className="w-full min-h-[52px] rounded-xl bg-[#0e0e0f] text-white text-base font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2">
              {saving ? <><Loader2 className="w-5 h-5 animate-spin" /> {R.saving}</> : R.save}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
