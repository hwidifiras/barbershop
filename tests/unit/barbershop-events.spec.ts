import { describe, it, expect } from 'vitest'
import { badgeText, bellBadge, canSee, eventStatus, eventTarget, isNoticeCode, sortBellItems, withMoves, type EventAppt, type Person } from '@/lib/barbershop-events'

const TZ = 'Africa/Tunis' // UTC+1
const now = new Date('2026-12-08T14:00:00Z') // 15:00 in Tunis
const NOW = now.getTime()
const owner: Person = { role: 'owner' }
const barber: Person = { role: 'barber', employeeId: 'emp-1', manageBookings: true }
const barberNoRights: Person = { role: 'barber', employeeId: 'emp-1', manageBookings: false }

function appt(p: Partial<EventAppt> = {}): EventAppt {
  return { id: 'a1', status: 'confirmed', starts_at: '2026-12-10T09:00:00Z', ends_at: '2026-12-10T09:30:00Z', move_state: null, move_of: null, ...p }
}

describe('canSee (who sees which event)', () => {
  it('the owner sees everything, owner-only included', () => {
    expect(canSee({ employee_ids: ['emp-2'], owner_only: false }, owner)).toBe(true)
    expect(canSee({ employee_ids: [], owner_only: true }, owner)).toBe(true)
  })
  it('a barber sees his own and shop-wide events, never another barber’s or owner-only ones', () => {
    expect(canSee({ employee_ids: ['emp-1'], owner_only: false }, barber)).toBe(true)
    expect(canSee({ employee_ids: ['emp-2', 'emp-1'], owner_only: false }, barber)).toBe(true)
    expect(canSee({ employee_ids: [], owner_only: false }, barber)).toBe(true)
    expect(canSee({ employee_ids: ['emp-2'], owner_only: false }, barber)).toBe(false)
    expect(canSee({ employee_ids: [], owner_only: true }, barber)).toBe(false)
  })
})

describe('eventStatus: move request', () => {
  it('à traiter only while still requested and held', () => {
    expect(eventStatus('move_request', appt({ status: 'pending', move_state: 'requested' }), NOW)).toEqual({ state: 'todo' })
  })
  it('each answer has its own label, whoever gave it', () => {
    const s = (m: string) => eventStatus('move_request', appt({ move_state: m }), NOW)
    expect(s('accepted')).toEqual({ state: 'done', code: 'move_accepted' })
    expect(s('refused')).toEqual({ state: 'done', code: 'move_refused' })
    expect(s('auto_accepted')).toEqual({ state: 'done', code: 'move_auto_accepted' })
    expect(s('auto_refused')).toEqual({ state: 'done', code: 'move_auto_refused' })
    expect(s('expired')).toEqual({ state: 'done', code: 'move_expired' })
  })
  it('a held visit cancelled or deleted is no longer à traiter', () => {
    expect(eventStatus('move_request', appt({ status: 'cancelled', move_state: 'requested' }), NOW)).toEqual({ state: 'done', code: 'move_gone' })
    expect(eventStatus('move_request', null, NOW)).toEqual({ state: 'done', code: 'move_gone' })
  })
})

describe('eventStatus: "Ce client a terminé ?"', () => {
  const ended = (minAgo: number, status = 'confirmed') =>
    appt({ status, starts_at: new Date(NOW - (minAgo + 30) * 60_000).toISOString(), ends_at: new Date(NOW - minAgo * 60_000).toISOString() })
  it('à traiter while the visit is open, up to 12 h after its end', () => {
    expect(eventStatus('close_nudge', ended(20), NOW)).toEqual({ state: 'todo' })
    expect(eventStatus('close_nudge', ended(20, 'pending'), NOW)).toEqual({ state: 'todo' })
    expect(eventStatus('close_nudge', ended(12 * 60 + 1), NOW)).toEqual({ state: 'done', code: 'still_open' })
  })
  it('closed / cancelled / absent / deleted are shown as such', () => {
    expect(eventStatus('close_nudge', ended(20, 'completed'), NOW)).toEqual({ state: 'done', code: 'closed' })
    expect(eventStatus('close_nudge', ended(20, 'paid'), NOW)).toEqual({ state: 'done', code: 'closed' })
    expect(eventStatus('close_nudge', ended(20, 'cancelled'), NOW)).toEqual({ state: 'done', code: 'cancelled' })
    expect(eventStatus('close_nudge', ended(20, 'no_show'), NOW)).toEqual({ state: 'done', code: 'no_show' })
    expect(eventStatus('close_nudge', null, NOW)).toEqual({ state: 'done', code: 'gone' })
  })
})

describe('eventStatus: information only', () => {
  it('new booking is info, or says it was cancelled / deleted', () => {
    expect(eventStatus('new_booking', appt(), NOW)).toEqual({ state: 'info' })
    expect(eventStatus('new_booking', appt({ status: 'completed' }), NOW)).toEqual({ state: 'info' })
    expect(eventStatus('new_booking', appt({ status: 'cancelled' }), NOW)).toEqual({ state: 'done', code: 'cancelled' })
    expect(eventStatus('new_booking', null, NOW)).toEqual({ state: 'done', code: 'gone' })
  })
  it('automatic move answer and unusual bookings are info', () => {
    expect(eventStatus('move_auto', appt(), NOW)).toEqual({ state: 'info' })
    expect(eventStatus('flood', null, NOW)).toEqual({ state: 'info' })
  })
})

describe('eventTarget: where a tap goes', () => {
  const todo = { state: 'todo' } as const
  const info = { state: 'info' } as const
  it('owner: action screens only while there is something to do', () => {
    expect(eventTarget('move_request', todo, appt(), owner, TZ, now)).toBe('/dashboard#deplacements')
    expect(eventTarget('close_nudge', todo, appt(), owner, TZ, now)).toBe('/dashboard?close=a1')
  })
  it('owner: once handled, the day of the visit with a note', () => {
    expect(eventTarget('move_request', { state: 'done', code: 'move_accepted' }, appt(), owner, TZ, now)).toBe('/booking?d=2026-12-10&done=move_accepted')
    expect(eventTarget('close_nudge', { state: 'done', code: 'closed' }, appt(), owner, TZ, now)).toBe('/booking?d=2026-12-10&done=closed')
  })
  it('owner: information opens the day; deleted visit opens today', () => {
    expect(eventTarget('new_booking', info, appt(), owner, TZ, now)).toBe('/booking?d=2026-12-10')
    expect(eventTarget('new_booking', { state: 'done', code: 'gone' }, null, owner, TZ, now)).toBe('/booking?d=2026-12-08&done=gone')
    expect(eventTarget('flood', info, null, owner, TZ, now)).toBe('/booking')
  })
  it('uses the shop day, not the UTC day', () => {
    // 23:30 UTC on the 9th is 00:30 on the 10th in Tunis.
    expect(eventTarget('new_booking', info, appt({ starts_at: '2026-12-09T23:30:00Z' }), owner, TZ, now)).toBe('/booking?d=2026-12-10')
  })
  it('barber: always his own screen', () => {
    expect(eventTarget('move_request', todo, appt(), barber, TZ, now)).toBe('/moi#deplacements')
    expect(eventTarget('move_request', todo, appt(), barberNoRights, TZ, now)).toBe('/moi?d=2026-12-10&done=move_waiting_owner')
    expect(eventTarget('close_nudge', todo, appt(), barber, TZ, now)).toBe('/moi?d=2026-12-10&close=a1')
    expect(eventTarget('close_nudge', { state: 'done', code: 'closed' }, appt(), barber, TZ, now)).toBe('/moi?d=2026-12-10&done=closed')
    expect(eventTarget('new_booking', info, appt(), barber, TZ, now)).toBe('/moi?d=2026-12-10')
  })
  it('every done code it can produce is a known note', () => {
    for (const c of ['move_accepted', 'move_refused', 'move_auto_accepted', 'move_auto_refused', 'move_expired', 'move_gone', 'closed', 'cancelled', 'no_show', 'gone', 'still_open', 'move_waiting_owner', 'moved']) {
      expect(isNoticeCode(c)).toBe(true)
    }
    expect(isNoticeCode('anything')).toBe(false)
    expect(isNoticeCode(null)).toBe(false)
  })
})

describe('a booking replaced by an accepted move', () => {
  const old = appt({ id: 'old', status: 'cancelled', starts_at: '2026-12-07T10:00:00Z' })
  it('says "Déplacé" (not "Annulé") and opens the new day', () => {
    const [a] = withMoves([old], [{ move_of: 'old', starts_at: '2026-12-11T09:00:00Z', move_state: 'accepted' }])
    const st = eventStatus('new_booking', a, NOW)
    expect(st).toEqual({ state: 'done', code: 'moved' })
    expect(eventTarget('new_booking', st, a, owner, TZ, now)).toBe('/booking?d=2026-12-11&done=moved')
  })
  it('a refused or still-waiting move does not count', () => {
    for (const m of ['refused', 'requested', 'auto_refused', 'expired']) {
      const [a] = withMoves([old], [{ move_of: 'old', starts_at: '2026-12-11T09:00:00Z', move_state: m }])
      expect(eventStatus('new_booking', a, NOW)).toEqual({ state: 'done', code: 'cancelled' })
    }
  })
})

describe('badgeText', () => {
  it('nothing at 0, the number up to 9, then 9+', () => {
    expect(badgeText(0)).toBeNull()
    expect(badgeText(3)).toBe('3')
    expect(badgeText(9)).toBe('9')
    expect(badgeText(12)).toBe('9+')
  })
})

describe('sortBellItems (bell order)', () => {
  const it_ = (id: string, kind: 'move_request' | 'close_nudge' | 'new_booking', state: 'todo' | 'done' | 'info', minAgo: number) =>
    ({ id, kind, state, createdAt: new Date(NOW - minAgo * 60_000).toISOString() })
  it('à traiter first: closing before moves, longest waiting first; then the rest newest first', () => {
    const { todo, rest } = sortBellItems([
      it_('new1', 'new_booking', 'info', 1),
      it_('moveNew', 'move_request', 'todo', 5),
      it_('done1', 'move_request', 'done', 2),
      it_('moveOld', 'move_request', 'todo', 50),
      it_('close', 'close_nudge', 'todo', 3),
      it_('old', 'new_booking', 'info', 300),
    ])
    expect(todo.map((i) => i.id)).toEqual(['close', 'moveOld', 'moveNew'])
    expect(rest.map((i) => i.id)).toEqual(['new1', 'done1', 'old'])
  })
})

describe('bellBadge (number on the bell)', () => {
  it('nothing new and nothing waiting: no number', () => {
    expect(bellBadge([{ unread: false, state: 'done' }, { unread: false, state: 'info' }])).toBeNull()
  })
  it('something new: red, counts new + waiting once', () => {
    expect(bellBadge([{ unread: true, state: 'todo' }, { unread: true, state: 'info' }, { unread: false, state: 'todo' }]))
      .toEqual({ text: '3', count: 3, tone: 'new' })
  })
  it('all seen but a move still waiting: orange, stays until handled', () => {
    expect(bellBadge([{ unread: false, state: 'todo' }, { unread: false, state: 'done' }])).toEqual({ text: '1', count: 1, tone: 'todo' })
  })
  it('caps at 9+', () => {
    expect(bellBadge(Array.from({ length: 12 }, () => ({ unread: false, state: 'todo' })))?.text).toBe('9+')
  })
})
