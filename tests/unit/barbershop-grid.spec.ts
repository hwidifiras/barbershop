import { describe, it, expect } from 'vitest'
import { checkGridStart, gridSlots, type GridBusy } from '@/lib/barbershop-grid'

const m = (hhmm: string) => { const [h, mm] = hhmm.split(':').map(Number); return h * 60 + mm }
const day = { open: m('09:00'), close: m('19:00') }
const visit = (s: string, e: string, overflows = false): GridBusy => ({ start: m(s), end: overflows ? m(s) + 60 : m(e), overflows })

describe('gridSlots: normal visits start on the hour', () => {
  it('empty day: 9:00, 10:00 ... 18:00 for a 45-min cut', () => {
    expect(gridSlots(day, [], 45)).toEqual(['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'])
  })
  it('10:00 booked (coupe 45): next is 11:00, not 10:45', () => {
    const s = gridSlots(day, [visit('10:00', '10:45')], 45)
    expect(s).not.toContain('10:00')
    expect(s).not.toContain('10:45')
    expect(s).toContain('11:00')
  })
  it('follows the opening time (opens at 10:00 -> 10, 11, 12...)', () => {
    expect(gridSlots({ open: m('10:00'), close: m('13:00') }, [], 45)).toEqual(['10:00', '11:00', '12:00'])
  })
})

describe('express: 15 min alone goes at x:45', () => {
  it('10:00 booked with a coupe complet: a barbe alone finds 10:45', () => {
    expect(gridSlots(day, [visit('10:00', '10:45')], 15)).toContain('10:45')
  })
  it('express never on the hour', () => {
    expect(checkGridStart(day, [], m('10:00'), 15)).toEqual({ ok: false, reason: 'off_grid' })
  })
  it('10:00 is coupe + soin (overflow): no 10:45', () => {
    expect(gridSlots(day, [visit('10:00', '11:15', true)], 15)).not.toContain('10:45')
  })
  it('one express per hour', () => {
    expect(gridSlots(day, [visit('10:00', '10:45'), visit('10:45', '11:00')], 15)).not.toContain('10:45')
  })
  it('an express booked does not take the hour from a full cut', () => {
    expect(gridSlots(day, [visit('10:45', '11:00')], 45)).toContain('10:00')
  })
})

describe('overflow: coupe complet + soin = 75 min', () => {
  it('keeps one slot and the next hour stays bookable', () => {
    const r = checkGridStart(day, [], m('10:00'), 75)
    expect(r).toEqual({ ok: true, kind: 'slot', overflows: true, blocksUntil: m('11:00') })
    expect(gridSlots(day, [visit('10:00', '11:15', true)], 45)).toContain('11:00')
  })
  it('never two overflows in a row', () => {
    const busy = [visit('10:00', '11:15', true)]
    expect(checkGridStart(day, busy, m('11:00'), 75)).toEqual({ ok: false, reason: 'double_overflow' })
    expect(checkGridStart(day, [visit('11:00', '12:15', true)], m('10:00'), 75)).toEqual({ ok: false, reason: 'double_overflow' })
    expect(checkGridStart(day, busy, m('12:00'), 75).ok).toBe(true)
  })
  it('an express already in the margin prevents an overflow there', () => {
    expect(checkGridStart(day, [visit('10:45', '11:00')], m('10:00'), 75)).toEqual({ ok: false, reason: 'taken' })
  })
  it('more than 30 min over (e.g. 2 h) needs the whole time free', () => {
    expect(checkGridStart(day, [visit('11:00', '11:45')], m('10:00'), 120)).toEqual({ ok: false, reason: 'taken' })
    expect(checkGridStart(day, [], m('10:00'), 120)).toMatchObject({ ok: true, overflows: false, blocksUntil: m('12:00') })
  })
  it('last hour: an overflowing combo may end up to 30 min after closing', () => {
    expect(checkGridStart(day, [], m('18:00'), 75)).toMatchObject({ ok: true, overflows: true, blocksUntil: m('19:00') })
    expect(gridSlots(day, [], 75).at(-1)).toBe('18:00')
  })
  it('a longer visit still cannot run past closing', () => {
    expect(checkGridStart(day, [], m('18:00'), 120)).toEqual({ ok: false, reason: 'outside_hours' })
  })
})

describe('other limits', () => {
  it("the barber's own off-grid booking blocks the slot it touches", () => {
    expect(gridSlots(day, [visit('10:30', '11:00')], 45)).not.toContain('10:00')
  })
  it('break', () => {
    expect(gridSlots({ ...day, breakStart: m('13:00'), breakEnd: m('14:00') }, [], 45)).not.toContain('13:00')
  })
  it('today: not too close to now', () => {
    expect(gridSlots(day, [], 45, { nowMinutes: m('10:40') })[0]).toBe('12:00')
  })
})
