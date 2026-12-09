'use client'

// Header bell in barbershop mode.
// SPEC 4.34: shows whether this phone receives the shop's notifications (red dot while it could but does not)
// and turns them on from a small panel.
// SPEC 4.35 (shop switch "Liste des notifications", off by default): the same panel lists the last 7 days of
// notifications, "À traiter" first until really handled, with a number for the ones this person has not seen.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, ChevronRight, X } from 'lucide-react'
import { fr } from '@/lib/barbershop-fr'
import { alertsNeedAttention } from '@/lib/barbershop-push'
import { bellBadge, sortBellItems } from '@/lib/barbershop-events'
import { PushCard, usePushState } from '@/components/settings/push-card'
import { loadBell, markBellRead, type BellData, type BellItem } from './bell-actions'

const B = fr.push.bell
const E = fr.push.events
const NOT_HERE_KEY = 'bb_alerts_not_here'
const REFRESH_MS = 60_000

function readNotHere(): boolean {
  try { return localStorage.getItem(NOT_HERE_KEY) === '1' } catch { return false }
}

/** Removes the phone's own notifications (in the notification bar) for events already seen or handled here. */
async function closePhoneNotifications(tags: Set<string>) {
  if (tags.size === 0 || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  try {
    const reg = await navigator.serviceWorker.getRegistration('/')
    if (!reg) return
    for (const n of await reg.getNotifications()) if (n.tag && tags.has(n.tag)) n.close()
  } catch { /* not supported here: nothing to clean */ }
}

function ago(iso: string, nowMs: number): string {
  const min = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 60_000))
  if (min < 1) return E.ago.now
  if (min < 60) return E.ago.min.replace('{n}', String(min))
  const h = Math.floor(min / 60)
  if (h < 24) return E.ago.hour.replace('{n}', String(h))
  return E.ago.day.replace('{n}', String(Math.floor(h / 24)))
}

/** The list, kept fresh: every minute while the screen is shown, when the app comes back, and when a push arrives. */
function useBell() {
  const [data, setData] = useState<BellData | null>(null)
  // When the list was read: "il y a 5 min" is counted from it (no clock read during render).
  const [loadedAt, setLoadedAt] = useState(0)
  const refresh = useCallback(async (): Promise<BellData | null> => {
    try {
      const d = await loadBell()
      setData(d)
      setLoadedAt(Date.now())
      // Handled elsewhere (another phone, the owner, the automatic choice) or already seen: clear it from the bar.
      if (d.enabled) void closePhoneNotifications(new Set(d.items.filter((i) => i.state === 'done' || !i.unread).map((i) => i.tag)))
      return d
    } catch { return null /* offline: keep what is shown */ }
  }, [])

  useEffect(() => {
    // First read after mount (async: the state is set once the server answered).
    const first = setTimeout(() => void refresh(), 0)
    const tick = setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, REFRESH_MS)
    function onVisible() { if (document.visibilityState === 'visible') void refresh() }
    function onMessage(e: MessageEvent) { if ((e.data as { type?: string } | null)?.type === 'bb-push') void refresh() }
    document.addEventListener('visibilitychange', onVisible)
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => {
      clearTimeout(first)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisible)
      navigator.serviceWorker?.removeEventListener('message', onMessage)
    }
  }, [refresh])

  return { data, setData, refresh, loadedAt }
}

/** `dark`: on the black top bar of the barber's own screen (/moi). */
export function AlertsBell({ dark = false }: { dark?: boolean } = {}) {
  const { state } = usePushState()
  const { data, setData, refresh, loadedAt } = useBell()
  const [open, setOpen] = useState(false)
  // Read once on the client. Safe for hydration: no dot and no panel while the state is still 'loading'.
  const [notHere, setNotHere] = useState(() => typeof window !== 'undefined' && readNotHere())
  const [showPhone, setShowPhone] = useState(false)
  // Where the panel opens (under the bell). Drawn on top of the whole page (portal), so floating buttons and the
  // bottom tab bar never cover it.
  const [pos, setPos] = useState<{ top: number; right: number; maxHeight: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  // Unseen when the panel was opened: they keep their dot while it stays open, so the person sees what was new.
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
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

  const list = data?.enabled ? data : null

  async function openPanel() {
    const r = buttonRef.current?.getBoundingClientRect()
    // Opens under the bar the bell sits in (black top bar, page header), never over it. Short on purpose:
    // 3-4 notifications show, the rest scrolls; it also stops above the bottom tab bar.
    const bar = rootRef.current?.parentElement?.getBoundingClientRect()
    if (r) {
      const top = Math.max(r.bottom, bar?.bottom ?? 0) + 8
      const maxHeight = Math.max(240, Math.min(window.innerHeight * 0.6, window.innerHeight - top - 96))
      setPos({ top, right: Math.max(8, window.innerWidth - r.right), maxHeight })
    }
    setOpen(true)
    setShowPhone(false)
    setNewIds(new Set())
    if (!list) return
    // Freshest list first, then opening the panel = seen (the dots stay while it is open).
    const d = await refresh()
    if (!d?.enabled) return
    const unread = d.items.filter((i) => i.unread)
    if (unread.length === 0) return
    setNewIds(new Set(unread.map((i) => i.id)))
    setData({ ...d, unread: 0, items: d.items.map((i) => ({ ...i, unread: false })) })
    void markBellRead(unread.map((i) => i.id))
    void closePhoneNotifications(new Set(unread.map((i) => i.tag)))
  }

  function setHidden(v: boolean) {
    try { if (v) localStorage.setItem(NOT_HERE_KEY, '1'); else localStorage.removeItem(NOT_HERE_KEY) } catch { /* ignore */ }
    setNotHere(v)
  }

  function go(item: BellItem) {
    void closePhoneNotifications(new Set([item.tag]))
    // A full page load on purpose: /n/<id> is a server route that checks the state right now and redirects.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/n/${item.id}`)
  }

  const phoneDot = alertsNeedAttention(state, notHere)
  const mark = list ? bellBadge(list.items) : null
  const badge = mark?.text ?? null
  // "Pas sur cet appareil" only makes sense while notifications are off but possible here.
  const canHide = state === 'ready' || state === 'ios-install' || state === 'denied'
  const label = mark
    ? (mark.tone === 'new' ? `${B.label}, ${badge} ${E.unreadLabel}${mark.count > 1 ? 's' : ''}` : `${B.label}, ${badge} ${E.todoChip.toLowerCase()}`)
    : phoneDot ? B.labelOff : B.label

  const { todo, rest } = sortBellItems(list?.items ?? [])
  const now = loadedAt

  const row = (i: BellItem) => (
    <li key={i.id}>
      <button type="button" onClick={() => go(i)} data-testid="bell-item"
        className={`w-full text-left flex items-start gap-2 rounded-lg px-2 py-2 min-h-[48px] hover:bg-gray-50 ${i.state === 'done' ? 'opacity-70' : ''}`}>
        <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${newIds.has(i.id) ? 'bg-blue-600' : 'bg-transparent'}`} aria-hidden />
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-2">
            <span className="text-sm font-semibold text-gray-900 truncate">{i.title}</span>
            {i.state === 'todo' && <span className="shrink-0 text-[11px] font-semibold rounded-full bg-amber-100 text-amber-900 px-2 py-0.5">{E.todoChip}</span>}
            {i.state === 'done' && i.done && <span className="shrink-0 text-[11px] font-medium rounded-full bg-gray-100 text-gray-700 px-2 py-0.5">{E.done[i.done]}</span>}
          </span>
          <span className="block text-xs text-gray-600 whitespace-pre-line line-clamp-2">{i.body}</span>
          <span className="block text-[11px] text-gray-400 mt-0.5">{ago(i.createdAt, now)}</span>
        </span>
        <ChevronRight className="w-4 h-4 mt-1 text-gray-300 shrink-0" aria-hidden />
      </button>
    </li>
  )

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button ref={buttonRef} type="button" onClick={() => (open ? setOpen(false) : void openPanel())}
        aria-label={label} aria-expanded={open} aria-haspopup="dialog"
        className={dark ? 'relative p-2 rounded-lg text-white/70' : 'relative p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors'}>
        <Bell className={dark ? 'w-5 h-5' : 'w-4 h-4'} />
        {badge ? (
          <span data-testid="bell-badge" data-tone={mark?.tone} aria-hidden
            className={`absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full ${mark?.tone === 'todo' ? 'bg-amber-500' : 'bg-red-600'} text-white text-[10px] font-bold leading-4 text-center ring-2 ${dark ? 'ring-[#0e0e0f]' : 'ring-white'}`}>{badge}</span>
        ) : phoneDot && (
          <span data-testid="bell-dot" className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-red-600 ring-2 ${dark ? 'ring-[#0e0e0f]' : 'ring-white'}`} aria-hidden />
        )}
      </button>

      {open && pos && createPortal(
        <>
          {/* Tap outside closes. */}
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-[60] cursor-default" onClick={() => setOpen(false)} />
          <div ref={panelRef} role="dialog" aria-label={B.panelTitle} tabIndex={-1}
            style={{ top: pos.top, right: pos.right, maxHeight: pos.maxHeight }}
            className="fixed z-[61] text-left text-gray-900 w-[min(92vw,380px)] overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl p-4 space-y-3 outline-none">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-900">{B.panelTitle}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label={B.close} className="p-1.5 -m-1.5 rounded-lg text-gray-500 hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* This phone: the full card while it needs attention (or without the list), else one quiet line. */}
            {!list || phoneDot || showPhone ? (
              <div className={list ? 'rounded-lg border border-gray-200 p-3' : ''}>
                <PushCard bare />
                {list && showPhone && !phoneDot && (
                  <button type="button" onClick={() => setShowPhone(false)} className="mt-2 text-xs underline text-gray-600">{E.hide}</button>
                )}
              </div>
            ) : state === 'on' ? (
              <p className="text-xs text-gray-500">
                {E.thisPhone} : <span className="text-green-700 font-medium">{E.phoneOn} ✓</span>{' '}
                <button type="button" onClick={() => setShowPhone(true)} className="underline text-gray-700">{E.manage}</button>
              </p>
            ) : null}

            {canHide && (!list || phoneDot || notHere) && (notHere ? (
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

            {list && (
              <div className="space-y-3">
                {todo.length > 0 && (
                  <section aria-label={E.todo}>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800 mb-1">{E.todo} ({todo.length})</h3>
                    <ul className="space-y-0.5">{todo.map(row)}</ul>
                  </section>
                )}
                {rest.length > 0 && (
                  <section aria-label={E.recent}>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1">{E.recent}</h3>
                    <ul className="space-y-0.5">{rest.map(row)}</ul>
                  </section>
                )}
                {list.items.length === 0 && <p className="text-sm text-gray-500">{E.empty}</p>}
              </div>
            )}
          </div>
        </>,
        document.body,
      )}
    </div>
  )
}
