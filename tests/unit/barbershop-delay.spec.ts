import { describe, it, expect } from 'vitest'
import { bookingCheckpoints, customEndMs, DONE_SHOWN, delayNotice, endTimeChoices, estimateDelays, needsEndTimeQuestion, queueFor, queueNow, slotDelayMin, type DelayAppt } from '@/lib/barbershop-delay'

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

describe('queueFor (client line, SPEC 4.17)', () => {
  it('Ahmed paid, Sami in the chair: Karim sees the done ticks, someone in the chair, nobody else ahead', () => {
    const q = queueFor(day(appt('ahmed', '14:00', '14:30', 'paid', '14:50')), at('14:55'), 'karim')
    expect(q).toEqual({ done: 3, current: 'other', ahead: 0 })
  })
  it('before anyone started: everyone booked earlier is ahead', () => {
    const q = queueFor(day(appt('ahmed', '14:00', '14:30')), at('13:30'), 'karim')
    expect(q).toEqual({ done: 0, current: null, ahead: 2 })
  })
  it('your turn', () => {
    const q = queueFor([
      appt('ahmed', '14:00', '14:30', 'paid', '14:30'),
      appt('sami', '14:30', '15:00', 'paid', '15:00'),
      appt('karim', '15:00', '15:30'),
    ], at('15:02'), 'karim')
    expect(q).toEqual({ done: 3, current: 'you', ahead: 0 })
  })
  it('absent clients are not counted', () => {
    const q = queueFor([
      appt('ahmed', '14:00', '14:30', 'paid', '14:30'),
      appt('sami', '14:30', '15:00', 'no_show', '14:40'),
      appt('karim', '15:00', '15:30'),
    ], at('14:45'), 'karim')
    expect(q).toEqual({ done: 3, current: null, ahead: 0 })
  })
  it('stale data or a closed appointment: nothing', () => {
    expect(queueFor(day(appt('ahmed', '14:00', '14:30')), at('15:45'), 'karim')).toBeNull()
    expect(queueFor(day(appt('ahmed', '14:00', '14:30', 'paid', '14:30')), at('14:35'), 'ahmed')).toBeNull()
  })
})

describe('finished visits are never counted for the public (owner rule)', () => {
  it('1, 2 or 5 visits done: always the same 3 ticks; none before the first', () => {
    const paid = (n: number) => Array.from({ length: n }, (_, i) =>
      appt(`p${i}`, `1${i}:00`, `1${i}:30`, 'paid', `1${i}:30`))
    for (const n of [1, 2, 5]) {
      const visits = [...paid(n), appt('me', '18:00', '18:30')]
      expect(queueFor(visits, at('17:00'), 'me')?.done).toBe(DONE_SHOWN)
      expect(queueNow(visits, at('17:00'))?.done).toBe(DONE_SHOWN)
    }
    expect(queueFor([appt('me', '18:00', '18:30')], at('17:00'), 'me')?.done).toBe(0)
  })
})

describe('queueNow (public shop floor, SPEC 4.17)', () => {
  it('Sami in the chair, Karim due and waiting, 20 min late', () => {
    const q = queueNow(day(appt('ahmed', '14:00', '14:30', 'paid', '14:50')), at('15:05'))
    expect(q).toEqual({ done: 3, current: true, waiting: 1, delayMin: 20 })
  })
  it('a later booking is not "waiting" yet', () => {
    const q = queueNow(day(appt('ahmed', '14:00', '14:30', 'paid', '14:28')), at('14:31'))
    expect(q).toEqual({ done: 3, current: true, waiting: 0, delayMin: 0 })
  })
  it('empty day: free, nothing waiting', () => {
    expect(queueNow([], at('10:00'))).toEqual({ done: 0, current: false, waiting: 0, delayMin: 0 })
  })
  it('stale: hidden', () => {
    expect(queueNow(day(appt('ahmed', '14:00', '14:30')), at('15:45'))).toBeNull()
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


describe('slotDelayMin (new booking today, SPEC 4.19)', () => {
  // Barber 45 min late: Ahmed paid 14:45 (booked 14:00-14:30 but started late), Sami 14:30-15:00 open.
  const late = [appt('ahmed', '14:00', '14:30', 'paid', '15:15'), appt('sami', '14:30', '15:00')]
  it('15:00 slot right after: ~45 min late, starts ~15:45', () => {
    const cps = bookingCheckpoints(late, at('15:16'))
    expect(slotDelayMin(cps, at('15:00'))).toBe(45)
  })
  it('a gap absorbs the delay: 17:00 slot is on time', () => {
    expect(slotDelayMin(bookingCheckpoints(late, at('15:16')), at('17:00'))).toBe(0)
  })
  it('below 15 min: 0', () => {
    const ok = [appt('ahmed', '14:00', '14:30', 'paid', '14:40'), appt('sami', '14:30', '15:00')]
    expect(slotDelayMin(bookingCheckpoints(ok, at('14:41')), at('15:00'))).toBe(0)
  })
  it('stale day: nothing', () => {
    expect(bookingCheckpoints(day(appt('ahmed', '14:00', '14:30')), at('15:45'))).toBeNull()
    expect(slotDelayMin(null, at('16:00'))).toBe(0)
  })
  it('empty day: 0', () => {
    expect(slotDelayMin(bookingCheckpoints([], at('10:00')), at('11:00'))).toBe(0)
  })
})

describe('late close question (SPEC 4.19)', () => {
  const malik = appt('malik', '00:45', '01:30')
  it('asked from 15 min after the planned end, only while open', () => {
    expect(needsEndTimeQuestion(malik, at('01:44'))).toBe(false)
    expect(needsEndTimeQuestion(malik, at('01:45'))).toBe(true)
    expect(needsEndTimeQuestion({ ...malik, status: 'paid' }, at('02:30'))).toBe(false)
  })
  it('choices: on time, another time (when after the end), now', () => {
    expect(endTimeChoices(malik.ends_at, at('01:50')).map((c) => c.key)).toEqual(['onTime', 'custom', 'now'])
    expect(endTimeChoices(malik.ends_at, at('01:50'))[1].atMs).toBe(at('01:40'))
    expect(endTimeChoices(malik.ends_at, at('01:50'))[0].atMs).toBe(at('01:30'))
    expect(endTimeChoices(malik.ends_at, at('01:38')).map((c) => c.key)).toEqual(['onTime', 'now'])
  })
  it('another time: typed HH:MM in the shop time zone, never in the future', () => {
    const now = Date.parse('2026-12-05T15:52:30Z') // 16:52 in Tunis
    expect(customEndMs(now, '16:40', 'Africa/Tunis')).toBe(Date.parse('2026-12-05T15:40:00Z'))
    expect(customEndMs(now, '16:52', 'Africa/Tunis')).toBe(Date.parse('2026-12-05T15:52:00Z'))
    expect(customEndMs(now, '16:53', 'Africa/Tunis')).toBeNull()
    expect(customEndMs(now, '9:05', 'Africa/Tunis')).toBe(Date.parse('2026-12-05T08:05:00Z'))
    expect(customEndMs(now, '25:00', 'Africa/Tunis')).toBeNull()
    expect(customEndMs(now, 'abc', 'Africa/Tunis')).toBeNull()
  })
})
