'use client'

// "Malik a fini à quelle heure ?" (docs/barbershop-mode/SPEC.md 4.19). Shown when Terminé / Encaisser is
// tapped 15+ min after the planned end, so a forgotten tap is not taken for a delay. One tap ("À l'heure
// prévue", "Maintenant") or "Autre heure…" to type the real time; the answer becomes appointments.closed_at.
// Used by Today, the Agenda and the barber's page.

import { useState } from 'react'
import { X } from 'lucide-react'
import { customEndMs, endTimeChoices } from '@/lib/barbershop-delay'
import { fr, fmt } from '@/lib/barbershop-fr'

const E = fr.endTime

export function EndTimeSheet({ clientName, endsAt, nowMs, timezone, onPick, onClose }: {
  clientName: string; endsAt: string; nowMs: number; timezone: string
  onPick: (atIso: string) => void; onClose: () => void
}) {
  const hhmm = (ms: number) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms))
  const choices = endTimeChoices(endsAt, nowMs)
  const custom = choices.find((c) => c.key === 'custom')
  const [typing, setTyping] = useState(false)
  const [value, setValue] = useState(custom ? hhmm(custom.atMs) : '')
  const typedMs = value ? customEndMs(nowMs, value, timezone) : null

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
          {choices.map((c, i) => c.key === 'custom' ? (
            typing ? (
              <div key={c.key} className="rounded-xl border border-gray-300 p-2 flex items-center gap-2">
                <label className="sr-only" htmlFor="end-time-custom">{E.customLabel}</label>
                <input id="end-time-custom" type="time" step={60} value={value} autoFocus
                  onChange={(e) => setValue(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-lg border border-gray-200 px-3 text-base font-bold text-gray-900" />
                <button type="button" disabled={typedMs === null} onClick={() => typedMs !== null && onPick(new Date(typedMs).toISOString())}
                  className="min-h-[44px] shrink-0 rounded-lg bg-[#0e0e0f] px-4 text-sm font-bold text-white disabled:opacity-40">
                  {fmt(E.customOk, { time: value || '—' })}
                </button>
              </div>
            ) : (
              <button key={c.key} type="button" onClick={() => setTyping(true)}
                className="min-h-[56px] rounded-xl text-base font-bold border border-gray-300 text-gray-900 bg-white">
                {E.custom}
              </button>
            )
          ) : (
            <button key={c.key} type="button" onClick={() => onPick(new Date(c.atMs).toISOString())}
              className={`min-h-[56px] rounded-xl text-base font-bold ${i === 0 ? 'bg-[var(--accent)] text-[#111]' : 'border border-gray-300 text-gray-900 bg-white'}`}>
              {fmt(c.key === 'onTime' ? E.onTime : E.now, { time: hhmm(c.atMs) })}
            </button>
          ))}
          {typing && value && typedMs === null && <p className="text-sm text-red-600" role="alert">{E.customFuture}</p>}
        </div>
      </div>
    </div>
  )
}
