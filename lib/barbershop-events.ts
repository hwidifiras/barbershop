// Notification list in the header bell (docs/barbershop-mode/SPEC.md 4.35). Pure rules only, shared by the
// list (what to show), the /n/<id> link (where a tap goes) and the tests (tests/unit/barbershop-events.spec.ts).
//
// The state of an event ("à traiter" or done, and how) is never stored: it is read from the appointment at
// the moment the list opens or the link is tapped, so a tap can never act on something already handled.

import { localYmd } from '@/lib/barbershop-today'

export const EVENT_KINDS = ['new_booking', 'move_request', 'move_auto', 'close_nudge', 'flood'] as const
export type EventKind = (typeof EVENT_KINDS)[number]

/** List window and size. */
export const EVENT_DAYS = 7
export const EVENT_LIMIT = 30
/** "Ce client a terminé ?" stops being "à traiter" 12 h after the visit's planned end (same as the pop-up). */
export const CLOSE_TODO_MAX_MIN = 12 * 60

export interface EventRow {
  id: string
  kind: EventKind
  appointment_id: string | null
  employee_ids: string[]
  owner_only: boolean
  created_at: string
}

/** The appointment as it is right now (null = deleted). */
export interface EventAppt {
  id: string
  status: string
  starts_at: string
  ends_at: string
  move_state: string | null
  move_of: string | null
  /** Start of the visit that replaced this one through an accepted move (read apart), if any. */
  moved_to?: string | null
}

export type Person = { role: 'owner' } | { role: 'barber'; employeeId: string; manageBookings: boolean }

/** Owner: everything. Barber: events meant for him, or for every phone of the shop; never owner-only ones. */
export function canSee(e: Pick<EventRow, 'employee_ids' | 'owner_only'>, who: Person): boolean {
  if (who.role === 'owner') return true
  if (e.owner_only) return false
  return e.employee_ids.length === 0 || e.employee_ids.includes(who.employeeId)
}

/** Codes of what already happened; the screens turn them into words (fr.events.done). */
export type DoneCode =
  | 'move_accepted' | 'move_refused' | 'move_auto_accepted' | 'move_auto_refused' | 'move_expired' | 'move_gone'
  | 'closed' | 'cancelled' | 'no_show' | 'gone' | 'still_open' | 'moved'

export type EventStatus =
  | { state: 'todo' }
  | { state: 'done'; code: DoneCode }
  | { state: 'info' }

const OPEN = new Set(['pending', 'confirmed'])
const DONE = new Set(['completed', 'paid'])

export function eventStatus(kind: EventKind, appt: EventAppt | null, nowMs: number): EventStatus {
  switch (kind) {
    case 'move_request': {
      if (!appt) return { state: 'done', code: 'move_gone' }
      switch (appt.move_state) {
        case 'requested': return appt.status === 'pending' ? { state: 'todo' } : { state: 'done', code: 'move_gone' }
        case 'accepted': return { state: 'done', code: 'move_accepted' }
        case 'refused': return { state: 'done', code: 'move_refused' }
        case 'auto_accepted': return { state: 'done', code: 'move_auto_accepted' }
        case 'auto_refused': return { state: 'done', code: 'move_auto_refused' }
        case 'expired': return { state: 'done', code: 'move_expired' }
        default: return { state: 'done', code: 'move_gone' }
      }
    }
    case 'close_nudge': {
      if (!appt) return { state: 'done', code: 'gone' }
      if (DONE.has(appt.status)) return { state: 'done', code: 'closed' }
      if (appt.status === 'cancelled') return { state: 'done', code: 'cancelled' }
      if (appt.status === 'no_show') return { state: 'done', code: 'no_show' }
      if (OPEN.has(appt.status)) {
        return Date.parse(appt.ends_at) >= nowMs - CLOSE_TODO_MAX_MIN * 60_000 ? { state: 'todo' } : { state: 'done', code: 'still_open' }
      }
      return { state: 'done', code: 'closed' }
    }
    case 'new_booking': {
      if (!appt) return { state: 'done', code: 'gone' }
      // Replaced by an accepted move: not a cancellation.
      if (appt.status === 'cancelled' && appt.moved_to) return { state: 'done', code: 'moved' }
      if (appt.status === 'cancelled') return { state: 'done', code: 'cancelled' }
      if (appt.status === 'no_show') return { state: 'done', code: 'no_show' }
      return { state: 'info' }
    }
    default:
      return { state: 'info' }
  }
}

/**
 * Where a tap goes, for this person, given the state right now. An action screen is only opened while there is
 * still something to do; otherwise the day of the visit opens with a short "déjà traité" note (`done=`).
 */
export function eventTarget(kind: EventKind, status: EventStatus, appt: EventAppt | null, who: Person, timezone: string, now: Date): string {
  // A moved visit opens the day it moved to.
  const day = localYmd(appt ? new Date(appt.moved_to ?? appt.starts_at) : now, timezone)
  const done = status.state === 'done' ? `&done=${status.code}` : ''
  if (who.role === 'owner') {
    if (kind === 'move_request' && status.state === 'todo') return '/dashboard#deplacements'
    if (kind === 'close_nudge' && status.state === 'todo' && appt) return `/dashboard?close=${appt.id}`
    if (kind === 'flood') return '/booking'
    return `/booking?d=${day}${done}`
  }
  // Barber: his own screen. Move requests are shown there only with the "gérer les rendez-vous" right.
  if (kind === 'move_request' && status.state === 'todo') return who.manageBookings ? '/moi#deplacements' : `/moi?d=${day}&done=move_waiting_owner`
  if (kind === 'close_nudge' && status.state === 'todo' && appt) return `/moi?d=${day}&close=${appt.id}`
  return `/moi?d=${day}${done}`
}

/** Shown on the page the tap opened. */
export const NOTICE_CODES = [
  'move_accepted', 'move_refused', 'move_auto_accepted', 'move_auto_refused', 'move_expired', 'move_gone',
  'closed', 'cancelled', 'no_show', 'gone', 'still_open', 'move_waiting_owner', 'moved',
] as const
export type NoticeCode = (typeof NOTICE_CODES)[number]
export function isNoticeCode(v: string | null | undefined): v is NoticeCode {
  return !!v && (NOTICE_CODES as readonly string[]).includes(v)
}

/** Bell number: unseen events, "9+" past nine. */
/** Adds `moved_to` to visits that were replaced by an accepted move (the new visit has move_of = the old one). */
export function withMoves<T extends EventAppt>(appts: T[], replacements: { move_of: string | null; starts_at: string; move_state: string | null }[]): T[] {
  const to = new Map<string, string>()
  for (const r of replacements) {
    if (r.move_of && (r.move_state === 'accepted' || r.move_state === 'auto_accepted')) to.set(r.move_of, r.starts_at)
  }
  return appts.map((a) => ({ ...a, moved_to: to.get(a.id) ?? null }))
}

export function badgeText(unread: number): string | null {
  if (unread <= 0) return null
  return unread > 9 ? '9+' : String(unread)
}

/** Number on the bell (owner's decision 2026-12-09): everything not seen yet plus everything still "à traiter",
 *  counted once. Red while something is new; orange once all is seen but something is still waiting, so the bell
 *  stays marked until the move is answered or the visit closed. */
export function bellBadge(items: { unread: boolean; state: string }[]): { text: string; tone: 'new' | 'todo'; count: number } | null {
  const count = items.filter((i) => i.unread || i.state === 'todo').length
  const text = badgeText(count)
  if (!text) return null
  return { text, count, tone: items.some((i) => i.unread) ? 'new' : 'todo' }
}

/** Most urgent first among things still to do: a client waiting to be closed, then move requests. */
const TODO_RANK: Partial<Record<EventKind, number>> = { close_nudge: 0, move_request: 1 }

/**
 * Bell order (owner's decision 2026-12-08): everything still "à traiter" first, most urgent kind first and,
 * within a kind, the one waiting longest first; then everything else, newest first.
 */
export function sortBellItems<T extends { kind: EventKind; state: 'todo' | 'done' | 'info'; createdAt: string }>(items: T[]): { todo: T[]; rest: T[] } {
  const t = (i: T) => Date.parse(i.createdAt)
  const todo = items.filter((i) => i.state === 'todo')
    .sort((a, b) => ((TODO_RANK[a.kind] ?? 9) - (TODO_RANK[b.kind] ?? 9)) || t(a) - t(b))
  const rest = items.filter((i) => i.state !== 'todo').sort((a, b) => t(b) - t(a))
  return { todo, rest }
}
