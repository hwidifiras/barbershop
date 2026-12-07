'use client'

// "Ce client a terminé ?" pop-up (SPEC 4.33), shown on the barber's /moi and on the owner's Aujourd'hui while
// the screen is open, only for today. Terminé / Encaisser use the screen's own buttons (same end-time question,
// same payment); "Plus tard" hides that visit for 10 minutes (remembered on this phone).

import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import { closeReminder, snooze, type ClosableVisit } from '@/lib/barbershop-close-reminder'

const P = fr.closePopup
const KEY = 'bb_close_snooze'
/** Time of a tap (event handlers only). */
const tapTime = () => Date.now()

export interface PopupVisit extends ClosableVisit { client: string; barber?: string | null }

export function ClosePopup({ visits, timezone, active, busy, onFinish, onCharge }: {
  visits: PopupVisit[]
  timezone: string
  /** False on another day than today. */
  active: boolean
  busy: boolean
  onFinish: (id: string) => void
  onCharge: (id: string) => void
}) {
  const [now, setNow] = useState(0)
  const [snoozed, setSnoozed] = useState<Record<string, number>>({})

  useEffect(() => {
    const first = setTimeout(() => {
      try { setSnoozed(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>) } catch { /* storage unavailable */ }
      setNow(Date.now())
    }, 0)
    const tick = setInterval(() => setNow(Date.now()), 30_000)
    return () => { clearTimeout(first); clearInterval(tick) }
  }, [])

  if (!active || now === 0) return null
  const r = closeReminder(visits, now, snoozed)
  if (!r) return null
  const { visit, others } = r
  const end = new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(visit.ends_at))

  function later() {
    const t = tapTime()
    const next = snooze(snoozed, visit.id, t)
    setSnoozed(next); setNow(t)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage unavailable */ }
  }

  return (
    <div className="fixed inset-0 z-40" role="alertdialog" aria-modal="true" aria-labelledby="close-popup-title">
      <div className="absolute inset-0 bg-black/50" />
      <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-3">
        <div className="flex items-start gap-3">
          <Clock className="w-6 h-6 shrink-0 text-orange-600 mt-0.5" aria-hidden />
          <div className="min-w-0">
            <h2 id="close-popup-title" className="text-lg font-bold text-gray-900">{fmt(P.title, { name: visit.client })}</h2>
            <p className="text-sm text-gray-600">
              {fmt(P.planned, { time: end })}{visit.barber ? ` · ${fmt(P.withBarber, { barber: visit.barber })}` : ''}
            </p>
            {others > 0 && <p className="text-sm font-semibold text-orange-700">{fmt(P.others, { n: others })}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" disabled={busy} onClick={() => onFinish(visit.id)}
            className="min-h-[52px] rounded-xl bg-[#0e0e0f] text-white text-base font-bold disabled:opacity-50">{fr.today.finish}</button>
          <button type="button" disabled={busy} onClick={() => onCharge(visit.id)}
            className="min-h-[52px] rounded-xl bg-[var(--accent,#9be15d)] text-[#111] text-base font-bold disabled:opacity-50">{fr.today.charge}</button>
        </div>
        <button type="button" onClick={later} className="w-full min-h-[44px] text-sm font-semibold text-gray-600 underline">{P.later}</button>
        <p className="text-xs text-gray-500 text-center">{P.hint}</p>
      </div>
    </div>
  )
}
