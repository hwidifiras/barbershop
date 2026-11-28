import { describe, it, expect } from 'vitest'
import { delayNotice, estimateDelays, type DelayAppt } from '@/lib/barbershop-delay'

// All times UTC; only differences matter.
const t = (hhmm: string) => `2026-11-28T${hhmm}:00Z`
const at = (hhmm: string) => Date.parse(t(hhmm))
const appt = (id: string, start: string, end: string, status = 'confirmed', closed: string | null = null): DelayAppt =>
  ({ id, starts_at: t(start), ends_at: t(end), status, closed_at: closed ? t(closed) : null })

// The example agreed with the owner: 14:00 Ahmed, 14:30 Sami, 15:00 Karim, 30 min each.
const day = (ahmed: DelayAppt) => [ahmed, appt('sami', '14:30', '15:00'), appt('karim', '15:00', '15:30')]

describe('estimateDelays', () => {
  it('Ahmed paid at 14:50: Sami starts ~14:50, Karim ~15:20 (20 min late)', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:50')), at('14:51'))
    expect(r.delayMin).toEqual({ sami: 20, karim: 20 })
    expect(r.start.karim).toBe(at('15:20'))
    expect(r.stale).toBe(false)
  })

  it('on time: no delay', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:28')), at('14:29'))
    expect(r.delayMin).toEqual({ sami: 0, karim: 0 })
  })

  it('finished early: nobody is moved earlier than booked', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:10')), at('14:11'))
    expect(r.start.sami).toBe(at('14:30'))
  })

  it('a cut running over pushes the next ones as the clock moves', () => {
    // Ahmed paid at 14:50, Sami (started ~14:50, 30 min) still not paid at 15:30.
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:50')), at('15:30'))
    expect(r.start.karim).toBe(at('15:35')) // now + 5 min
    expect(r.delayMin.karim).toBe(35)
  })

  it('absent and cancelled clients free their time', () => {
    const r = estimateDelays([
      appt('ahmed', '14:00', '14:30', 'paid', '14:50'),
      appt('sami', '14:30', '15:00', 'no_show', '14:51'),
      appt('karim', '15:00', '15:30'),
    ], at('14:52'))
    expect(r.delayMin.karim).toBe(0)
  })

  it('"Terminé" counts like "Encaisser"', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'completed', '14:50')), at('14:51'))
    expect(r.delayMin.karim).toBe(20)
  })

  it('a visit forgotten for 90 min makes the whole estimate stale', () => {
    // Nothing closed since the 14:00 client; it is 15:45.
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30')), at('15:45'))
    expect(r.stale).toBe(true)
  })
})

describe('delayNotice', () => {
  const karim = appt('karim', '15:00', '15:30')
  it('20 min late: shown, arrive at 15:10 (estimated 15:20 minus 10)', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:50')), at('14:51'))
    expect(delayNotice(r, karim)).toEqual({ minutes: 20, arriveAt: at('15:10') })
  })
  it('below 15 min: nothing shown', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:40')), at('14:41'))
    expect(delayNotice(r, karim)).toBeNull()
  })
  it('stale data: nothing shown', () => {
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30')), at('15:45'))
    expect(delayNotice(r, karim)).toBeNull()
  })
  it('rounds the delay to 5 min and the arrival time down to 5 min, never before the booking', () => {
    // Ahmed paid 14:47 -> Sami 14:47-15:17 -> Karim 15:17 (17 min late) -> shown as 15, arrive 15:05.
    const r = estimateDelays(day(appt('ahmed', '14:00', '14:30', 'paid', '14:47')), at('14:48'))
    expect(delayNotice(r, karim)).toEqual({ minutes: 15, arriveAt: at('15:05') })
  })
})
