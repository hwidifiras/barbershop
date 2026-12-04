'use client'

// "Demandes de déplacement" (docs/barbershop-mode/SPEC.md 4.26): the client asked online to move his visit.
// Accepter = the new time replaces the old one; Refuser = the old visit stays and the held time is freed.
// Shown on the owner's "Aujourd'hui" and on a barber's own page (his clients only).

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Phone } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import { shortName } from '@/lib/barbershop-name'
import type { MoveRequest } from '@/lib/barbershop-move'

const M = fr.moves

export function MoveRequests({ rows, timezone, autoAction, decide }: {
  rows: MoveRequest[]
  timezone: string
  autoAction: 'accept' | 'refuse'
  decide: (id: string, accept: boolean) => Promise<{ ok: boolean; error?: string }>
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (rows.length === 0) return null

  const when = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const hour = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  async function run(id: string, accept: boolean) {
    setBusy(id); setError(null)
    const r = await decide(id, accept)
    setBusy(null)
    if (!r.ok) setError(r.error === 'already' ? M.already : M.failed)
    router.refresh()
  }

  return (
    <section id="deplacements" className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 space-y-2">
      <h2 className="text-base font-bold text-gray-900">{fmt(M.title, { n: rows.length })}</h2>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {rows.map((r) => (
        <div key={r.id} className="rounded-lg bg-white border border-amber-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-gray-900 truncate">{r.clientName || M.client}</span>
            {r.clientPhone && (
              <a href={`tel:${r.clientPhone}`} className="shrink-0 inline-flex items-center gap-1 text-sm text-gray-700 underline">
                <Phone className="w-3.5 h-3.5" />{r.clientPhone}
              </a>
            )}
          </div>
          {r.summary && <div className="text-xs text-gray-500">{r.summary}</div>}
          <div className="mt-1 text-sm text-gray-800 flex flex-wrap items-center gap-1.5">
            <span className="line-through text-gray-500">{r.oldStart ? when(r.oldStart) : '—'}{r.oldBarber ? ` · ${shortName(r.oldBarber)}` : ''}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-label={M.to} />
            <span className="font-semibold">{when(r.newStart)}{r.newBarber ? ` · ${shortName(r.newBarber)}` : ''}</span>
          </div>
          {r.dueAt && <div className="text-xs text-gray-500 mt-0.5">{fmt(autoAction === 'accept' ? M.autoAccept : M.autoRefuse, { time: hour(r.dueAt) })}</div>}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy === r.id} onClick={() => void run(r.id, true)}
              className="min-h-[44px] rounded-lg bg-[#0e0e0f] text-white text-sm font-semibold disabled:opacity-50">{M.accept}</button>
            <button type="button" disabled={busy === r.id} onClick={() => { if (window.confirm(M.refuseConfirm)) void run(r.id, false) }}
              className="min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-red-600 disabled:opacity-50">{M.refuse}</button>
          </div>
        </div>
      ))}
    </section>
  )
}
