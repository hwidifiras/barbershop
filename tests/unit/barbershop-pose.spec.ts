import { describe, it, expect } from 'vitest'
import { partsCollide, poseColumns, poseInputError, poseOf, splitBooked, visitPose, workParts } from '@/lib/barbershop-pose'
import { checkGridStart, gridSlots, type GridBusy } from '@/lib/barbershop-grid'
import { computeBarberSlots } from '@/lib/barbershop-slots'
import { estimateDelays, type DelayAppt } from '@/lib/barbershop-delay'
import type { DayHours } from '@/lib/booking-availability'

// SPEC 4.41 "Avec temps de pose". The owner's example: protéine 15 min work / 45 min pose / 30 min finish = 90 min.
const m = (hhmm: string) => { const [h, mm] = hhmm.split(':').map(Number); return h * 60 + mm }
const PROT = { id: 'prot', duration_min: 90, pose_after_min: 15, pose_min: 45 }
const COUPE = { id: 'coupe', duration_min: 30, pose_after_min: null, pose_min: null }
const SOIN = { id: 'soin', duration_min: 60, pose_after_min: 10, pose_min: 30 }
const svc = new Map([PROT, COUPE, SOIN].map((s) => [s.id, s]))
const line = (s: { id: string; duration_min: number }) => ({ service_id: s.id, duration_min: s.duration_min })

describe('poseOf: the three parts of a service', () => {
  it('protéine 15 / 45 / 30', () => expect(poseOf(PROT)).toEqual({ after: 15, len: 45, final: 30 }))
  it('no pose (every service before S3)', () => expect(poseOf(COUPE)).toBeNull())
  it('unusable numbers count as no pose (safe side)', () => {
    expect(poseOf({ duration_min: 60, pose_after_min: 15, pose_min: 45 })).toBeNull() // nothing after the pose
    expect(poseOf({ duration_min: 90, pose_after_min: 15, pose_min: null })).toBeNull()
    expect(poseOf({ duration_min: 90, pose_after_min: 0, pose_min: 45 })).toBeNull()
  })
})

describe('poseInputError: what the owner types in Réglages', () => {
  it('accepts 15 / 45 / 30', () => expect(poseInputError(15, 45, 30)).toBeNull())
  it('refuses parts under 5 min or not by 5', () => {
    expect(poseInputError(0, 45, 30)).toBe('step')
    expect(poseInputError(15, 44, 30)).toBe('step')
    expect(poseInputError(15, 45, 0)).toBe('step')
  })
})

describe('visitPose: one pose per visit, the pose service done last', () => {
  it('protéine alone: pose from +15 to +60', () => {
    expect(visitPose([line(PROT)], svc)).toEqual({ ok: true, pose: { offset: 15, len: 45 } })
  })
  it('coupe + protéine: the cut first, pose from +45', () => {
    expect(visitPose([line(COUPE), line(PROT)], svc)).toEqual({ ok: true, pose: { offset: 45, len: 45 } })
    expect(visitPose([line(PROT), line(COUPE)], svc)).toEqual({ ok: true, pose: { offset: 45, len: 45 } })
  })
  it('no pose service: no pose', () => expect(visitPose([line(COUPE)], svc)).toEqual({ ok: true, pose: null }))
  it('two pose services in one visit: refused', () => {
    expect(visitPose([line(PROT), line(SOIN)], svc)).toEqual({ ok: false, error: 'two_poses' })
  })
})

describe('workParts / partsCollide / poseColumns / splitBooked', () => {
  it('10:00 protéine works 10:00-10:15 and 11:00-11:30', () => {
    expect(workParts(m('10:00'), 90, { offset: 15, len: 45 })).toEqual([[m('10:00'), m('10:15')], [m('11:00'), m('11:30')]])
  })
  it('a window outside the visit is one block (safe side)', () => {
    expect(workParts(m('10:00'), 60, { offset: 15, len: 45 })).toEqual([[m('10:00'), m('11:00')]])
  })
  it('a visit inside the pose does not collide; one over the work does', () => {
    const parts = workParts(m('10:00'), 90, { offset: 15, len: 45 })
    expect(partsCollide(parts, [{ start: m('10:30'), end: m('10:45') }])).toBe(false)
    expect(partsCollide(parts, [{ start: m('10:50'), end: m('11:10') }])).toBe(true)
  })
  it('stores the pose window in ISO', () => {
    const start = Date.parse('2026-12-12T09:00:00Z')
    expect(poseColumns(start, { offset: 15, len: 45 })).toEqual({ pose_from: '2026-12-12T09:15:00.000Z', pose_until: '2026-12-12T10:00:00.000Z' })
    expect(poseColumns(start, null)).toEqual({ pose_from: null, pose_until: null })
  })
  it('splits a booked visit around its pose, else keeps it whole', () => {
    const a = { starts_at: '2026-12-12T09:00:00Z', ends_at: '2026-12-12T10:30:00Z', pose_from: '2026-12-12T09:15:00Z', pose_until: '2026-12-12T10:00:00Z' }
    expect(splitBooked(a)).toEqual([
      { starts_at: '2026-12-12T09:00:00Z', ends_at: '2026-12-12T09:15:00Z' },
      { starts_at: '2026-12-12T10:00:00Z', ends_at: '2026-12-12T10:30:00Z' },
    ])
    expect(splitBooked({ ...a, pose_from: null, pose_until: null })).toEqual([{ starts_at: a.starts_at, ends_at: a.ends_at }])
  })
})

describe('grid shops (fixed slots): free times with a pose', () => {
  const day = { open: m('09:00'), close: m('19:00') }
  const POSE = { offset: 15, len: 45 }
  it('a protéine at 10:00 leaves the pose free for a barbe (express spot 10:45)', () => {
    // What the booking page receives for the barber: the two work parts of the protéine.
    const busy: GridBusy[] = [{ start: m('10:00'), end: m('10:15'), overflows: false }, { start: m('11:00'), end: m('11:30'), overflows: false }]
    expect(gridSlots(day, busy, 15)).toContain('10:45')
    // As one 90-min block (no pose), 10:45 is taken.
    expect(gridSlots(day, [{ start: m('10:00'), end: m('11:30'), overflows: false }], 15)).not.toContain('10:45')
  })
  it('a protéine never overflows: it holds its real 90 min, the whole visit must fit before closing', () => {
    const r = checkGridStart(day, [], m('17:00'), 90, undefined, POSE)
    expect(r.ok).toBe(true)
    expect(checkGridStart(day, [], m('18:00'), 90, undefined, POSE).ok).toBe(false) // ends 19:30, after closing
  })
  it('a protéine can be booked around a visit sitting in its pose', () => {
    const busy: GridBusy[] = [{ start: m('10:30'), end: m('10:45'), overflows: false }]
    expect(checkGridStart(day, busy, m('10:00'), 90, undefined, POSE).ok).toBe(true)
    // Without the pose (same 90 min) it would be taken.
    expect(checkGridStart(day, busy, m('10:00'), 90).ok).toBe(false)
  })
  it('but not when a visit sits on its work parts', () => {
    const busy: GridBusy[] = [{ start: m('11:00'), end: m('11:15'), overflows: false }]
    expect(checkGridStart(day, busy, m('10:00'), 90, undefined, POSE)).toEqual({ ok: false, reason: 'taken' })
  })
})

describe('free-time shops: free times with a pose', () => {
  const TZ = 'Africa/Tunis' // UTC+1
  const dayHours: DayHours = { day_of_week: 2, is_open: true, open_time: '09:00', close_time: '13:00', break_start: null, break_end: null }
  it('a protéine at 9:00 fits around a barbe booked 9:30-9:45 (inside its pose)', () => {
    const booked = [{ starts_at: '2026-11-24T08:30:00Z', ends_at: '2026-11-24T08:45:00Z' }] // 9:30-9:45 Tunis
    const withPose = computeBarberSlots({ dayHours, durationMin: 90, booked, timezone: TZ, pose: { offset: 15, len: 45 } })
    const without = computeBarberSlots({ dayHours, durationMin: 90, booked, timezone: TZ })
    expect(withPose).toContain('09:00')
    expect(without).not.toContain('09:00')
  })
  it('the whole visit must still fit before closing', () => {
    const s = computeBarberSlots({ dayHours, durationMin: 90, booked: [], timezone: TZ, pose: { offset: 15, len: 45 } })
    expect(s).toContain('11:30')
    expect(s).not.toContain('12:00')
  })
})

describe('delay estimate with a pose', () => {
  const t = (hhmm: string) => `2026-11-28T${hhmm}:00Z`
  const at = (hhmm: string) => Date.parse(t(hhmm))
  const prot = (status = 'confirmed', closed: string | null = null): DelayAppt =>
    ({ id: 'prot', starts_at: t('10:00'), ends_at: t('11:30'), pose_from: t('10:15'), pose_until: t('11:00'), status, closed_at: closed ? t(closed) : null })
  const barbe: DelayAppt = { id: 'barbe', starts_at: t('10:30'), ends_at: t('10:45'), status: 'confirmed', closed_at: null }
  it('a barbe booked inside the pose is not pushed back by the protéine', () => {
    const r = estimateDelays([prot(), barbe], at('09:50'))
    expect(r.delayMin.barbe).toBe(0)
    expect(r.start.barbe).toBe(at('10:30'))
  })
  it('without the pose, the same 90-min visit would push the barbe to 11:30', () => {
    const r = estimateDelays([{ ...prot(), pose_from: null, pose_until: null }, barbe], at('09:50'))
    expect(r.start.barbe).toBe(at('11:30'))
  })
  it('the next client after the protéine waits for its finish', () => {
    const next: DelayAppt = { id: 'next', starts_at: t('11:30'), ends_at: t('12:00'), status: 'confirmed', closed_at: null }
    const r = estimateDelays([prot(), barbe, next], at('09:50'))
    expect(r.delayMin.next).toBe(0)
    // A barbe running late into the finish pushes the next client.
    const late: DelayAppt = { ...barbe, starts_at: t('10:50'), ends_at: t('11:20') }
    const r2 = estimateDelays([prot(), late, next], at('09:50'))
    expect(r2.start.next).toBe(at('11:50'))
  })
})
