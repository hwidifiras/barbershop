'use client'

// SPEC 4.43: one-tap WhatsApp list (new online bookings to confirm, or tomorrow's reminders on /moi).
// Same model as "Rappels pour demain" on Aujourd'hui: WhatsApp opens with the text ready, the row is marked.

import { useState } from 'react'
import { Check, ChevronDown, MessageCircle } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import { timeWord, waLink, whenWord } from '@/lib/barbershop-wa-manual'
import { markWaSent } from '@/lib/barbershop-wa-actions'

const R = fr.today.reminders
const W = fr.waManual

export interface WaListRow { id: string; starts_at: string; name: string; phone: string | null; summary: string }

export function WaListCard({ kind, rows, doneIds, shop, timezone, testId }: {
  kind: 'confirm' | 'reminder'
  rows: WaListRow[]
  doneIds: string[]
  shop: string
  timezone: string
  testId?: string
}) {
  const [open, setOpen] = useState(false)
  const [tapped, setTapped] = useState<string[]>([])
  const [error, setError] = useState(false)
  const [nowMs] = useState(() => Date.now())
  if (rows.length === 0) return null

  const done = (id: string) => doneIds.includes(id) || tapped.includes(id)
  const url = (r: WaListRow) => waLink(r.phone, kind, { name: r.name, shop, startsAt: r.starts_at, nowMs, timezone })
  const left = rows.filter((r) => !done(r.id) && url(r)).length
  const t = kind === 'confirm'
    ? { title: W.confirmTitle, left: W.confirmLeft, all: W.confirmAllDone, hint: W.confirmHint, sendFor: W.confirmFor }
    : { title: W.remindersTitle, left: R.left, all: R.allDone, hint: R.hint, sendFor: R.sendFor }

  async function mark(id: string) {
    setError(false)
    setTapped((l) => [...l, id])
    const res = await markWaSent(id, kind).catch(() => ({ ok: false }))
    if (!res.ok) { setTapped((l) => l.filter((x) => x !== id)); setError(true) }
  }

  return (
    <section className="rounded-xl bg-white border border-gray-200" data-testid={testId}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="w-full flex items-center gap-3 p-4 text-left min-h-[60px]">
        <MessageCircle className="w-5 h-5 shrink-0 text-green-700" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-gray-900">{t.title}</h2>
          <p className={`text-xs ${left > 0 ? 'font-semibold text-green-700' : 'text-gray-500'}`}>{left > 0 ? fmt(t.left, { n: left }) : t.all}</p>
        </div>
        <ChevronDown className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4">
          <p className="text-xs text-gray-500">{t.hint}</p>
          {error && <p role="alert" className="mt-2 text-sm text-red-600">{R.error}</p>}
          <ul className="mt-2 divide-y divide-gray-100">
            {rows.map((r) => {
              const link = url(r)
              const when = kind === 'confirm' ? `${whenWord(r.starts_at, nowMs, timezone)} ${timeWord(r.starts_at, timezone)}` : timeWord(r.starts_at, timezone)
              return (
                <li key={r.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-gray-900 truncate">{r.name}</div>
                    <div className="text-xs text-gray-500 truncate">{when}{r.summary ? ` · ${r.summary}` : ''}</div>
                  </div>
                  {!link ? (
                    <span className="shrink-0 text-xs text-gray-500">{R.noPhone}</span>
                  ) : done(r.id) ? (
                    <a href={link} target="_blank" rel="noopener noreferrer" aria-label={fmt(t.sendFor, { name: r.name })}
                      className="shrink-0 inline-flex items-center gap-1 min-h-[44px] px-3 text-sm text-green-700">
                      <Check className="w-4 h-4" /> {R.done}
                    </a>
                  ) : (
                    <a href={link} target="_blank" rel="noopener noreferrer" onClick={() => void mark(r.id)} aria-label={fmt(t.sendFor, { name: r.name })}
                      className="shrink-0 inline-flex items-center min-h-[44px] rounded-lg bg-[#0e0e0f] text-white px-4 text-sm font-semibold">
                      {R.send}
                    </a>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
