import { describe, it, expect } from 'vitest'
import { cleanUnpaidDays, groupByDay, unpaidLimits, unpaidTotal, UNPAID_DAYS_DEFAULT } from '@/lib/barbershop-unpaid'

const TZ = 'Africa/Tunis' // UTC+1, no summer time

describe('cleanUnpaidDays', () => {
  it('keeps 1..30 whole days', () => {
    expect(cleanUnpaidDays(1)).toBe(1)
    expect(cleanUnpaidDays(7)).toBe(7)
    expect(cleanUnpaidDays('3')).toBe(3)
  })
  it('anything else is the default (2)', () => {
    for (const v of [0, -1, 31, 2.5, 'x', '', null, undefined, NaN]) expect(cleanUnpaidDays(v)).toBe(UNPAID_DAYS_DEFAULT)
  })
})

describe('unpaidLimits (shop time zone)', () => {
  // 2026-12-10 00:30 in Tunis = 2026-12-09 23:30 UTC: already "the 10th" for the shop.
  const justAfterMidnight = Date.parse('2026-12-09T23:30:00Z')
  it('2 days: today and yesterday stay in Aujourd\'hui', () => {
    expect(unpaidLimits(justAfterMidnight, 2, TZ)).toEqual({ boxFrom: '2026-12-08T23:00:00.000Z', todayFrom: '2026-12-09T23:00:00.000Z' })
  })
  it('1 day: only today', () => {
    expect(unpaidLimits(justAfterMidnight, 1, TZ).boxFrom).toBe('2026-12-09T23:00:00.000Z')
  })
  it('7 days, across a month change', () => {
    expect(unpaidLimits(Date.parse('2026-12-03T10:00:00Z'), 7, TZ).boxFrom).toBe('2026-11-26T23:00:00.000Z')
  })
  it('a bad setting falls back to 2 days', () => {
    expect(unpaidLimits(justAfterMidnight, 0, TZ)).toEqual(unpaidLimits(justAfterMidnight, 2, TZ))
  })
})

describe('unpaidTotal', () => {
  it('counts visits and adds prices, a missing price counts 0', () => {
    expect(unpaidTotal([{ price: 20 }, { price: '5.5' }, { price: null }])).toEqual({ count: 3, amount: 25.5 })
    expect(unpaidTotal([])).toEqual({ count: 0, amount: 0 })
  })
})

describe('groupByDay', () => {
  it('newest day first, times in order inside a day, days in the shop time zone', () => {
    const rows = [
      { id: 'a', starts_at: '2026-12-06T10:30:00Z' },
      { id: 'b', starts_at: '2026-12-07T14:00:00Z' },
      { id: 'c', starts_at: '2026-12-06T09:00:00Z' },
      { id: 'd', starts_at: '2026-12-06T23:30:00Z' }, // 00:30 on the 7th in Tunis
    ]
    expect(groupByDay(rows, TZ).map((g) => [g.ymd, g.rows.map((r) => r.id)])).toEqual([
      ['2026-12-07', ['d', 'b']],
      ['2026-12-06', ['c', 'a']],
    ])
  })
})
