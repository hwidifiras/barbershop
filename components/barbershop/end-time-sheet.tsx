'use client'

// "Malik a fini à quelle heure ?" (docs/barbershop-mode/SPEC.md 4.19). Shown when Terminé / Encaisser is
// tapped 15+ min after the planned end, so a forgotten tap is not taken for a delay. One tap; the answer
// becomes appointments.closed_at. Used by Today and the Agenda.

import { X } from 'lucide-react'
import { endTimeChoices, type EndChoice } from '@/lib/barbershop-delay'
import { fr, fmt } from '@/lib/barbershop-fr'

const E = fr.endTime

export function EndTimeSheet({ clientName, endsAt, nowMs, timezone, onPick, onClose }: {
  clientName: string; endsAt: string; nowMs: number; timezone: string
  onPick: (atIso: string) => void; onClose: () => void
}) {
  const hhmm = (ms: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms))
  const label = (key: EndChoice, atMs: number) =>
    key === 'onTime' ? fmt(E.onTime, { time: hhmm(atMs) }) : key === 'ago10' ? fmt(E.ago10, { time: hhmm(atMs) }) : fmt(E.now, { time: hhmm(atMs) })
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={fmt(E.title, { name: clientName })}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900">{fmt(E.title, { name: clientName })}</h2>
            <p className="text-sm text-gray-500 mt-0.5">{E.hint}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={fr.nav.close} className="p-2 -mr-2 rounded-lg text-gray-500"><X className="w-5 h-5" /></button>
        </div>
        <div className="mt-4 grid gap-2">
          {endTimeChoices(endsAt, nowMs).map((c, i) => (
            <button key={c.key} type="button" onClick={() => onPick(new Date(c.atMs).toISOString())}
              className={`min-h-[56px] rounded-xl text-base font-bold ${i === 0 ? 'bg-[var(--accent)] text-[#111]' : 'border border-gray-300 text-gray-900 bg-white'}`}>
              {label(c.key, c.atMs)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
