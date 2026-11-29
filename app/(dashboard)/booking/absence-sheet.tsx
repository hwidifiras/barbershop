'use client'

// "Absence" from the phone Agenda (docs/barbershop-mode/SPEC.md 4.20): the whole shop closed or one barber
// away, for full days or a few hours. The weekly hours are not touched. After saving, the clients already
// booked in that time are listed with a one-tap WhatsApp message and "Reporter"; nothing is cancelled.

import { useEffect, useMemo, useState } from 'react'
import { Loader2, MessageCircle, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { absenceMessage, absenceRange, affectedBy } from '@/lib/barbershop-absence'
import { reminderUrl } from '@/lib/barbershop-reminders'
import { shortName } from '@/lib/barbershop-name'
import { fr, fmt } from '@/lib/barbershop-fr'
import type { PostponeTarget } from './postpone-sheet'

const X_ = fr.absence

interface Barber { id: string; name: string }
interface Affected {
  id: string; starts_at: string; ends_at: string; status: string; employee_id: string | null
  clients: { name: string; phone: string | null } | null
}

export function AbsenceSheet({ business, ymd, barbers, defaultBarberId, onClose, onSaved, onPostpone }: {
  business: { id: string; name: string; slug: string; timezone: string }
  ymd: string
  barbers: Barber[]
  defaultBarberId: string
  onClose: () => void
  /** The absence is stored: refresh the screen behind. */
  onSaved: () => void
  onPostpone: (target: PostponeTarget) => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const tz = business.timezone
  const [who, setWho] = useState<string>(defaultBarberId) // '' = whole shop
  const [from, setFrom] = useState(ymd)
  const [to, setTo] = useState(ymd)
  const [allDay, setAllDay] = useState(true)
  const [startTime, setStartTime] = useState('14:00')
  const [endTime, setEndTime] = useState('17:00')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [affected, setAffected] = useState<Affected[] | null>(null) // set once saved
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const oneDay = from === to
  const barberName = (id: string | null) => barbers.find((b) => b.id === id)?.name ?? null
  const when = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  async function save() {
    const range = absenceRange({ from, to, allDay: allDay || !oneDay, startTime, endTime }, tz)
    if (!range) { setError(X_.errorRange); return }
    setSaving(true); setError(null)
    const employeeId = who || null
    const { error: err } = await supabase.from('time_off').insert({
      business_id: business.id, employee_id: employeeId, ...range, note: note.trim() || null,
    })
    if (err) { setSaving(false); setError(X_.errorSave); return }
    // Clients already booked in that time (any day of the absence).
    const { data } = await supabase.from('appointments')
      .select('id, starts_at, ends_at, status, employee_id, clients(name, phone)')
      .eq('business_id', business.id)
      .lt('starts_at', range.ends_at).gt('ends_at', range.starts_at)
      .in('status', ['pending', 'confirmed'])
      .order('starts_at')
    setSaving(false)
    setAffected(affectedBy((data ?? []) as unknown as Affected[], { employee_id: employeeId, ...range }))
    onSaved()
  }

  // Only rendered after a tap (never on the server), so the page address is available.
  const link = typeof window !== 'undefined' ? `${window.location.origin}/book/${business.slug}` : ''

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={X_.title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">{X_.title}</h2>
          <button type="button" onClick={onClose} aria-label={fr.nav.close} className="p-2 -mr-2 rounded-lg text-gray-500"><X className="w-5 h-5" /></button>
        </div>

        {affected === null ? (
          <div className="mt-3 space-y-4">
            <div>
              <div className="text-xs font-semibold text-gray-500 mb-2">{X_.who}</div>
              <div className="flex flex-wrap gap-2">
                {[{ id: '', name: X_.wholeShop }, ...barbers].map((b) => (
                  <button key={b.id || 'shop'} type="button" aria-pressed={who === b.id} onClick={() => setWho(b.id)}
                    className={`min-h-[40px] px-4 rounded-full text-sm font-medium border ${who === b.id ? 'bg-[#0e0e0f] text-white border-transparent' : 'bg-white text-gray-700 border-gray-300'}`}>
                    {b.id ? shortName(b.name) : b.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-gray-500">{X_.from}</span>
                <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value) }}
                  className="mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-gray-500">{X_.to}</span>
                <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)}
                  className="mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base" />
              </label>
            </div>

            {oneDay && (
              <label className="flex items-center justify-between gap-3 min-h-[48px]">
                <span className="text-sm font-medium text-gray-900">{X_.allDay}</span>
                <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="w-6 h-6 accent-[var(--accent)]" />
              </label>
            )}

            {oneDay && !allDay && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-gray-500">{X_.hoursFrom}</span>
                  <input type="time" step={900} value={startTime} onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base" />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-gray-500">{X_.hoursTo}</span>
                  <input type="time" step={900} value={endTime} onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base" />
                </label>
              </div>
            )}

            <label className="block">
              <span className="text-xs font-semibold text-gray-500">{X_.note}</span>
              <input type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={X_.notePlaceholder}
                className="mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base" />
            </label>

            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

            <button type="button" disabled={saving} onClick={() => void save()}
              className="w-full min-h-[52px] rounded-xl bg-[#0e0e0f] text-white text-base font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2">
              {saving ? <><Loader2 className="w-5 h-5 animate-spin" /> {X_.saving}</> : X_.save}
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-sm font-semibold text-green-700">{X_.saved}</p>
            {affected.length === 0 ? (
              <p className="text-sm text-gray-600">{X_.noneAffected}</p>
            ) : (
              <>
                <div>
                  <div className="text-base font-bold text-gray-900">{fmt(X_.affected, { n: affected.length })}</div>
                  <p className="text-sm text-gray-500 mt-0.5">{X_.affectedHint}</p>
                </div>
                <ul className="space-y-2">
                  {affected.map((a) => {
                    const url = link ? reminderUrl(a.clients?.phone, absenceMessage({
                      name: a.clients?.name ?? null, when: when(a.starts_at), shop: business.name, link, barber: who ? barberName(who) : null,
                    })) : null
                    return (
                      <li key={a.id} className="rounded-xl border border-gray-200 p-3">
                        <div className="text-sm font-semibold text-gray-900 capitalize">{when(a.starts_at)}</div>
                        <div className="text-sm text-gray-600">{a.clients?.name ?? fr.today.walkInClient}{barberName(a.employee_id) ? ` · ${shortName(barberName(a.employee_id)!)}` : ''}</div>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          {url ? (
                            <a href={url} target="_blank" rel="noopener noreferrer"
                              className="min-h-[44px] rounded-lg border border-green-600 text-green-700 text-sm font-semibold inline-flex items-center justify-center gap-1.5">
                              <MessageCircle className="w-4 h-4" /> {X_.whatsapp}
                            </a>
                          ) : (
                            <span className="min-h-[44px] rounded-lg bg-gray-50 text-gray-400 text-sm inline-flex items-center justify-center">{X_.noPhone}</span>
                          )}
                          <button type="button" onClick={() => onPostpone({
                            id: a.id, starts_at: a.starts_at, ends_at: a.ends_at, employee_id: a.employee_id,
                            clientName: a.clients?.name ?? fr.today.walkInClient, clientPhone: a.clients?.phone ?? null,
                          })} className="min-h-[44px] rounded-lg bg-[#0e0e0f] text-white text-sm font-semibold">{X_.postpone}</button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
            <button type="button" onClick={onClose} className="w-full min-h-[48px] rounded-xl border border-gray-300 text-sm font-semibold text-gray-800">{X_.done}</button>
          </div>
        )}
      </div>
    </div>
  )
}
