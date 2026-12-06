'use client'

// "Demandes de déplacement" (docs/barbershop-mode/SPEC.md 4.26): the client asked online to move his visit.
// Accepter = the new time replaces the old one; Refuser = the old visit stays and the held time is freed.
// Shown on the owner's "Aujourd'hui" and on a barber's own page (his clients only).
// The client is not notified automatically: after the answer, WhatsApp / SMS buttons open the barber's own app
// with the message written (SMS for a number without WhatsApp).

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Phone } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import { shortName } from '@/lib/barbershop-name'
import { tellLinks } from '@/lib/phone'
import type { MoveRequest } from '@/lib/barbershop-move'

const M = fr.moves

export function MoveRequests({ rows, timezone, autoAction, decide, wrapClass }: {
  rows: MoveRequest[]
  /** Outer spacing; the card stays mounted after the last answer so the "tell the client" buttons remain. */
  wrapClass?: string
  timezone: string
  autoAction: 'accept' | 'refuse'
  decide: (id: string, accept: boolean) => Promise<{ ok: boolean; error?: string }>
}) {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The request just answered, kept on screen (the list refreshes without it) so the barber can tell the client.
  const [told, setTold] = useState<{ row: MoveRequest; accepted: boolean } | null>(null)
  if (rows.length === 0 && !told) return null

  const when = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const hour = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  async function run(id: string, accept: boolean) {
    setBusy(id); setError(null)
    const r = await decide(id, accept)
    setBusy(null)
    if (!r.ok) setError(r.error === 'already' ? M.already : M.failed)
    else {
      const row = rows.find((x) => x.id === id)
      // Only when the number can be used: otherwise there is nothing to tap and the card would stay empty.
      if (row && tellLinks(row.clientPhone, '')) setTold({ row, accepted: accept })
    }
    router.refresh()
  }

  const longWhen = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const tell = told && (() => {
    const { row, accepted } = told
    const first = row.clientName.trim().split(/\s+/)[0] ?? ''
    const at = accepted ? row.newStart : row.oldStart
    const text = fmt(accepted ? M.msgAccepted : M.msgRefused, { name: first, when: at ? longWhen(at) : '' }).replace('Bonjour ,', 'Bonjour,')
    return { links: tellLinks(row.clientPhone, text), name: row.clientName || M.client, accepted }
  })()

  return (
    <div className={wrapClass}>
    <section id="deplacements" className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 space-y-2">
      {rows.length > 0 && <h2 className="text-base font-bold text-gray-900">{fmt(M.title, { n: rows.length })}</h2>}
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {tell?.links && (
        <div role="status" className="rounded-lg bg-white border border-green-300 p-3 space-y-2">
          <p className="text-sm font-semibold text-gray-900">{fmt(tell.accepted ? M.acceptedDone : M.refusedDone, { name: tell.name })}</p>
          <div className="grid grid-cols-2 gap-2">
            <a href={tell.links.whatsapp} target="_blank" rel="noopener noreferrer"
              className="min-h-[44px] rounded-lg bg-[#25D366] text-white text-sm font-semibold inline-flex items-center justify-center">{M.tellWhatsapp}</a>
            <a href={tell.links.sms}
              className="min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-gray-900 inline-flex items-center justify-center">{M.tellSms}</a>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-gray-500">{M.tellHint}</span>
            <button type="button" onClick={() => setTold(null)} className="shrink-0 min-h-[36px] px-2 text-sm text-gray-600 underline">{M.tellClose}</button>
          </div>
        </div>
      )}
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
    </div>
  )
}
