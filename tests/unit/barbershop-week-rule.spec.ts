import { describe, expect, it } from 'vitest'
import { moveDueAt, moveTooLate, weekRule, type PriorVisit } from '@/lib/barbershop-week-rule'

const now = new Date('2026-12-07T09:00:00Z')
const at = (iso: string) => new Date(iso)
const v = (p: Partial<PriorVisit>): PriorVisit => ({ id: 'a', starts_at: '2026-12-10T13:00:00Z', status: 'confirmed', service_id: 'coupe', move_state: null, ...p })

describe('weekRule', () => {
  it('no visit: ok', () => {
    expect(weekRule([], at('2026-12-12T10:00:00Z'), 'coupe', now)).toEqual({ kind: 'ok' })
  })
  it('a coming visit within 7 days after: move', () => {
    expect(weekRule([v({})], at('2026-12-12T10:00:00Z'), 'coupe', now).kind).toBe('move')
  })
  it('a coming visit within 7 days before the existing one: move too', () => {
    expect(weekRule([v({})], at('2026-12-08T10:00:00Z'), 'barbe', now).kind).toBe('move')
  })
  it('7 days or more away: ok', () => {
    expect(weekRule([v({})], at('2026-12-17T13:00:00Z'), 'coupe', now)).toEqual({ kind: 'ok' })
  })
  it('a cancelled visit does not count', () => {
    expect(weekRule([v({ status: 'cancelled' })], at('2026-12-12T10:00:00Z'), 'coupe', now)).toEqual({ kind: 'ok' })
  })
  it('done with the same service within 7 days: same_service', () => {
    const done = v({ starts_at: '2026-12-05T13:00:00Z', status: 'paid' })
    expect(weekRule([done], at('2026-12-08T10:00:00Z'), 'coupe', now).kind).toBe('same_service')
  })
  it('done with another service: ok (a brushing after a coupe)', () => {
    const done = v({ starts_at: '2026-12-05T13:00:00Z', status: 'completed' })
    expect(weekRule([done], at('2026-12-08T10:00:00Z'), 'brushing', now)).toEqual({ kind: 'ok' })
  })
  it('a past visit never closed counts as done', () => {
    const past = v({ starts_at: '2026-12-06T13:00:00Z', status: 'confirmed' })
    expect(weekRule([past], at('2026-12-08T10:00:00Z'), 'coupe', now).kind).toBe('same_service')
    expect(weekRule([past], at('2026-12-08T10:00:00Z'), 'barbe', now).kind).toBe('ok')
  })
  it('a request waiting: move_pending', () => {
    const held = v({ id: 'h', status: 'pending', move_state: 'requested' })
    expect(weekRule([v({}), held], at('2026-12-20T10:00:00Z'), 'coupe', now).kind).toBe('move_pending')
  })
  it('picks the visit closest to the new time', () => {
    const r = weekRule([v({ id: 'far', starts_at: '2026-12-13T13:00:00Z' }), v({ id: 'close', starts_at: '2026-12-09T13:00:00Z' })], at('2026-12-08T10:00:00Z'), 'coupe', now)
    expect(r.kind === 'move' && r.visit.id).toBe('close')
  })
})

describe('move timing', () => {
  it('due after the shop delay', () => {
    expect(moveDueAt(now, 120, at('2026-12-10T13:00:00Z'), at('2026-12-12T10:00:00Z')).toISOString()).toBe('2026-12-07T11:00:00.000Z')
  })
  it('never after the earlier visit', () => {
    expect(moveDueAt(now, 120, at('2026-12-07T10:00:00Z'), at('2026-12-12T10:00:00Z')).toISOString()).toBe('2026-12-07T10:00:00.000Z')
  })
  it('too late within 30 min of either visit', () => {
    expect(moveTooLate(now, at('2026-12-07T09:20:00Z'), at('2026-12-12T10:00:00Z'))).toBe(true)
    expect(moveTooLate(now, at('2026-12-07T10:00:00Z'), at('2026-12-12T10:00:00Z'))).toBe(false)
  })
})
