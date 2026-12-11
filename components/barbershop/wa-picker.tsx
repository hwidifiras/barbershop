'use client'

// SPEC 4.43: a WhatsApp button that opens a small sheet of ready texts (Confirmation · Rappel · Retard ·
// Message libre). Each opens WhatsApp with the text written; the barber presses Envoyer. Used only when the
// shop turned on "Messages WhatsApp à la main"; otherwise the screens keep their plain WhatsApp link.

import { useState, type ReactNode } from 'react'
import { MessageCircle, X } from 'lucide-react'
import { fr } from '@/lib/barbershop-fr'
import { kindsFor, waLink, waText, type WaKind } from '@/lib/barbershop-wa-manual'
import { markWaSent } from '@/lib/barbershop-wa-actions'

const W = fr.waManual
const LABEL: Record<WaKind, string> = { confirm: W.confirm, reminder: W.reminder, late: W.late, free: W.free }

export function WaPicker({ phone, name, shop, timezone, startsAt, appointmentId, className, children }: {
  phone: string | null | undefined
  name: string
  shop: string
  timezone: string
  /** The visit's start; none (e.g. Clients page) = only "Message libre". */
  startsAt?: string | null
  /** Marks confirmation / reminder as sent (so the lists on Aujourd'hui and /moi stop showing it). */
  appointmentId?: string
  className?: string
  children?: ReactNode
}) {
  const [nowMs, setNowMs] = useState<number | null>(null)
  const [opened, setOpened] = useState<WaKind[]>([])
  if (!waLink(phone, 'free', { name, shop, nowMs: 0, timezone })) return null
  const ctx = (now: number) => ({ name, shop, startsAt, nowMs: now, timezone })

  return (
    <>
      <button type="button" data-testid="wa-picker" onClick={() => setNowMs(Date.now())} className={className}>
        {children ?? <><MessageCircle className="w-4 h-4" />WhatsApp</>}
      </button>
      {nowMs !== null && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={W.pick}>
          <div className="absolute inset-0 bg-black/60" onClick={() => setNowMs(null)} />
          <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-gray-900">{W.pick}</h2>
                <p className="text-sm text-gray-500 mt-0.5 truncate">{name}</p>
              </div>
              <button type="button" onClick={() => setNowMs(null)} aria-label={W.close} className="p-2 -mr-2 rounded-lg text-gray-500"><X className="w-5 h-5" /></button>
            </div>
            <ul className="mt-3 grid gap-2">
              {kindsFor(startsAt, nowMs, timezone).map((k) => (
                <li key={k}>
                  <a href={waLink(phone, k, ctx(nowMs))!} target="_blank" rel="noopener noreferrer" data-testid={`wa-${k}`}
                    onClick={() => {
                      setOpened((l) => [...l, k])
                      if (appointmentId && (k === 'confirm' || k === 'reminder')) void markWaSent(appointmentId, k).catch(() => {})
                    }}
                    className="block rounded-xl border border-gray-300 p-3 active:bg-gray-50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-gray-900">{LABEL[k]}</span>
                      {opened.includes(k) && <span className="text-xs font-semibold text-green-700">{W.sent}</span>}
                    </span>
                    <span className="block text-xs text-gray-500 mt-1 line-clamp-2">{waText(k, ctx(nowMs))}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
