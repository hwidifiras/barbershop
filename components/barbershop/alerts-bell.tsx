'use client'

// Header bell in barbershop mode (docs/barbershop-mode/SPEC.md 4.34). It used to be a plain link to
// Réglages → Notifications. Now it shows whether this phone receives the shop's notifications: a red dot
// while it could but does not, and a tap opens a small panel to turn them on right here.

import { useEffect, useRef, useState } from 'react'
import { Bell, X } from 'lucide-react'
import { fr } from '@/lib/barbershop-fr'
import { alertsNeedAttention } from '@/lib/barbershop-push'
import { PushCard, usePushState } from '@/components/settings/push-card'

const B = fr.push.bell
const NOT_HERE_KEY = 'bb_alerts_not_here'

function readNotHere(): boolean {
  try { return localStorage.getItem(NOT_HERE_KEY) === '1' } catch { return false }
}

/** `dark`: on the black top bar of the barber's own screen (/moi). */
export function AlertsBell({ dark = false }: { dark?: boolean } = {}) {
  const { state } = usePushState()
  const [open, setOpen] = useState(false)
  // Read once on the client. Safe for hydration: no dot and no panel while the state is still 'loading'.
  const [notHere, setNotHere] = useState(() => typeof window !== 'undefined' && readNotHere())
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    panelRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  function setHidden(v: boolean) {
    try { if (v) localStorage.setItem(NOT_HERE_KEY, '1'); else localStorage.removeItem(NOT_HERE_KEY) } catch { /* ignore */ }
    setNotHere(v)
  }

  const dot = alertsNeedAttention(state, notHere)
  // "Pas sur cet appareil" only makes sense while notifications are off but possible here.
  const canHide = state === 'ready' || state === 'ios-install' || state === 'denied'

  return (
    <div className="relative shrink-0">
      <button ref={buttonRef} type="button" onClick={() => setOpen((o) => !o)}
        aria-label={dot ? B.labelOff : B.label} aria-expanded={open} aria-haspopup="dialog"
        className={dark ? 'relative p-2 rounded-lg text-white/70' : 'relative p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors'}>
        <Bell className={dark ? 'w-5 h-5' : 'w-4 h-4'} />
        {dot && <span data-testid="bell-dot" className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ${dark ? 'ring-[#0e0e0f]' : 'ring-white'}`} aria-hidden />}
      </button>

      {open && (
        <>
          {/* Tap outside closes. */}
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
          <div ref={panelRef} role="dialog" aria-label={B.panelTitle} tabIndex={-1}
            className="absolute right-0 top-full mt-2 z-50 text-left text-gray-900 w-[min(92vw,360px)] max-h-[75dvh] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl p-4 space-y-3 outline-none">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">{B.panelTitle}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label={B.close} className="p-1.5 -m-1.5 rounded-lg text-gray-500 hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <PushCard bare />
            {canHide && (notHere ? (
              <p className="text-xs text-gray-500">
                {B.notHereOn}{' '}
                <button type="button" onClick={() => setHidden(false)} className="underline font-medium text-gray-700">{B.notHereUndo}</button>
              </p>
            ) : (
              <div className="text-xs text-gray-500">
                <button type="button" onClick={() => setHidden(true)} className="underline font-medium text-gray-700 min-h-[32px]">{B.notHere}</button>
                <span className="block">{B.notHereHint}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
