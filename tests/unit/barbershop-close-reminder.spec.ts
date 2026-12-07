// SPEC 4.33: "Ce client a terminé ?" pop-up rules.
import { describe, expect, it } from 'vitest'
import { CLOSE_SNOOZE_MIN, closeReminder, snooze } from '@/lib/barbershop-close-reminder'

const MIN = 60_000
const now = Date.parse('2026-12-07T15:00:00Z')
const v = (id: string, startMin: number, endMin: number, status = 'confirmed') => ({
  id, status, starts_at: new Date(now + startMin * MIN).toISOString(), ends_at: new Date(now + endMin * MIN).toISOString(),
})

describe('close pop-up (SPEC 4.33)', () => {
  it('waits 5 minutes after the planned end', () => {
    expect(closeReminder([v('a', -40, -4)], now, {})).toBeNull()
    expect(closeReminder([v('a', -40, -5)], now, {})?.visit.id).toBe('a')
  })

  it('never for a visit already closed, cancelled or absent, nor one still running', () => {
    for (const s of ['completed', 'paid', 'cancelled', 'no_show']) expect(closeReminder([v('a', -60, -30, s)], now, {})).toBeNull()
    expect(closeReminder([v('a', -10, 20)], now, {})).toBeNull()
  })

  it('asks about the earliest first and counts the others', () => {
    const r = closeReminder([v('late', -30, -10), v('early', -90, -60), v('running', -5, 25)], now, {})
    expect(r?.visit.id).toBe('early')
    expect(r?.others).toBe(1)
  })

  it('"Plus tard" hides that visit for 10 minutes, then it comes back', () => {
    const list = [v('a', -90, -60), v('b', -40, -20)]
    const s = snooze({}, 'a', now)
    expect(closeReminder(list, now, s)?.visit.id).toBe('b')
    expect(closeReminder([list[0]], now + 5 * MIN, s)).toBeNull()
    expect(closeReminder([list[0]], now + CLOSE_SNOOZE_MIN * MIN, s)?.visit.id).toBe('a')
  })

  it('no pop-up for a visit that ended more than 12 hours ago', () => {
    expect(closeReminder([v('old', -13 * 60, -12 * 60 - 1)], now, {})).toBeNull()
  })

  it('old snoozes are dropped when a new one is saved', () => {
    const s = snooze({ gone: now - 1, still: now + MIN }, 'x', now)
    expect(Object.keys(s).sort()).toEqual(['still', 'x'])
  })
})

import { closePopupOn } from '@/lib/barbershop-close-popup-flag'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Minimal stand-in for `db.from('businesses').select(...).eq(...).maybeSingle()`. */
const fakeDb = (result: { data: unknown; error: unknown } | 'throw') => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { if (result === 'throw') throw new Error('x'); return result } }) }) }),
}) as unknown as SupabaseClient

describe('close pop-up switch (SPEC 4.33)', () => {
  it('on only when the shop turned it on', async () => {
    expect(await closePopupOn(fakeDb({ data: { close_popup: true }, error: null }), 'b')).toBe(true)
    expect(await closePopupOn(fakeDb({ data: { close_popup: false }, error: null }), 'b')).toBe(false)
  })
  it('off, without breaking the screen, when the column does not exist yet or the read fails', async () => {
    expect(await closePopupOn(fakeDb({ data: null, error: { code: '42703', message: 'column does not exist' } }), 'b')).toBe(false)
    expect(await closePopupOn(fakeDb('throw'), 'b')).toBe(false)
  })
})
