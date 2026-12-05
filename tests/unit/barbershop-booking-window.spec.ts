import { describe, expect, it } from 'vitest'
import { bookingWindow, checkBookingWindow, DAYS_AHEAD } from '@/lib/barbershop-booking-window'

const now = new Date('2026-12-05T10:00:00Z')
const base = { today: '2026-12-05', now, opensOn: null }

describe('bookingWindow', () => {
  it('14 days from today', () => {
    expect(bookingWindow('2026-12-05', null)).toEqual({ first: '2026-12-05', last: '2026-12-18' })
    expect(DAYS_AHEAD).toBe(14)
  })
  it('starts on the opening date when it is later', () => {
    expect(bookingWindow('2026-12-05', '2026-12-10')).toEqual({ first: '2026-12-10', last: '2026-12-23' })
  })
})

describe('checkBookingWindow', () => {
  it('a normal booking later today or next week is fine', () => {
    expect(checkBookingWindow({ ...base, date: '2026-12-05', startsAt: new Date('2026-12-05T15:00:00Z') })).toEqual({ ok: true })
    expect(checkBookingWindow({ ...base, date: '2026-12-12', startsAt: new Date('2026-12-12T09:00:00Z') })).toEqual({ ok: true })
  })
  it('a time that passed a few minutes ago is still accepted, an older one is refused', () => {
    expect(checkBookingWindow({ ...base, date: '2026-12-05', startsAt: new Date('2026-12-05T09:57:00Z') }).ok).toBe(true)
    expect(checkBookingWindow({ ...base, date: '2026-12-05', startsAt: new Date('2026-12-05T09:00:00Z') })).toEqual({ ok: false, reason: 'past' })
    expect(checkBookingWindow({ ...base, date: '2026-12-01', startsAt: new Date('2026-12-01T09:00:00Z') })).toEqual({ ok: false, reason: 'past' })
  })
  it('the last offered day and one day of slack pass; further is refused', () => {
    expect(checkBookingWindow({ ...base, date: '2026-12-18', startsAt: new Date('2026-12-18T09:00:00Z') }).ok).toBe(true)
    expect(checkBookingWindow({ ...base, date: '2026-12-19', startsAt: new Date('2026-12-19T09:00:00Z') }).ok).toBe(true)
    expect(checkBookingWindow({ ...base, date: '2026-12-20', startsAt: new Date('2026-12-20T09:00:00Z') })).toEqual({ ok: false, reason: 'too_far' })
    expect(checkBookingWindow({ ...base, date: '2030-01-01', startsAt: new Date('2030-01-01T09:00:00Z') })).toEqual({ ok: false, reason: 'too_far' })
  })
  it('with an opening date, the window moves with it', () => {
    expect(checkBookingWindow({ ...base, opensOn: '2026-12-10', date: '2026-12-23', startsAt: new Date('2026-12-23T09:00:00Z') }).ok).toBe(true)
  })
})
