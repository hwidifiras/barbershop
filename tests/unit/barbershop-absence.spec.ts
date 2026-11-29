import { describe, it, expect } from 'vitest'
import { absenceBusy, absenceMessage, absenceRange, absencesOn, affectedBy, type TimeOff } from '@/lib/barbershop-absence'

const TZ = 'Africa/Tunis' // UTC+1, no DST

describe('absenceRange', () => {
  it('one full day: local midnight to next midnight', () => {
    expect(absenceRange({ from: '2026-12-04', to: '2026-12-04', allDay: true }, TZ))
      .toEqual({ starts_at: '2026-12-03T23:00:00.000Z', ends_at: '2026-12-04T23:00:00.000Z' })
  })
  it('several days', () => {
    expect(absenceRange({ from: '2026-12-10', to: '2026-12-15', allDay: true }, TZ)?.ends_at).toBe('2026-12-15T23:00:00.000Z')
  })
  it('hours on one day', () => {
    expect(absenceRange({ from: '2026-12-05', to: '2026-12-05', allDay: false, startTime: '14:00', endTime: '17:00' }, TZ))
      .toEqual({ starts_at: '2026-12-05T13:00:00.000Z', ends_at: '2026-12-05T16:00:00.000Z' })
  })
  it('nonsense is refused', () => {
    expect(absenceRange({ from: '2026-12-05', to: '2026-12-04', allDay: true }, TZ)).toBeNull()
    expect(absenceRange({ from: '2026-12-05', to: '2026-12-05', allDay: false, startTime: '17:00', endTime: '14:00' }, TZ)).toBeNull()
  })
})

const rows: TimeOff[] = [
  { id: 'closed', employee_id: null, starts_at: '2026-12-03T23:00:00.000Z', ends_at: '2026-12-04T23:00:00.000Z', note: null },
  { id: 'firas', employee_id: 'firas', starts_at: '2026-12-05T13:00:00.000Z', ends_at: '2026-12-05T16:00:00.000Z', note: 'médecin' },
  { id: 'anwar', employee_id: 'anwar', starts_at: '2026-12-09T23:00:00.000Z', ends_at: '2026-12-15T23:00:00.000Z', note: null },
]
const barbers = [{ id: 'firas', days_off: [1] }, { id: 'anwar', days_off: [] }] // Firas off on Mondays

describe('absencesOn', () => {
  it('shop closed all day', () => {
    const d = absencesOn('2026-12-04', TZ, rows, barbers)
    expect(d).toHaveLength(1)
    expect(d[0]).toMatchObject({ id: 'closed', employeeId: null, allDay: true })
  })
  it('Firas away for hours', () => {
    expect(absencesOn('2026-12-05', TZ, rows, barbers)[0]).toMatchObject({ employeeId: 'firas', allDay: false, note: 'médecin' })
  })
  it('a long leave covers each day fully', () => {
    expect(absencesOn('2026-12-12', TZ, rows, barbers)[0]).toMatchObject({ employeeId: 'anwar', allDay: true })
  })
  it('regular Monday off', () => {
    // 2026-12-07 is a Monday
    expect(absencesOn('2026-12-07', TZ, rows, barbers)).toEqual([expect.objectContaining({ employeeId: 'firas', regular: true, allDay: true })])
  })
  it('normal day: nothing', () => {
    expect(absencesOn('2026-12-08', TZ, rows, barbers)).toEqual([])
  })
})

describe('absenceBusy', () => {
  it("a shop closure blocks everyone, a barber's absence only him", () => {
    const d = absencesOn('2026-12-05', TZ, rows, barbers)
    expect(absenceBusy(d, 'firas')).toHaveLength(1)
    expect(absenceBusy(d, 'anwar')).toHaveLength(0)
    expect(absenceBusy(absencesOn('2026-12-04', TZ, rows, barbers), 'anwar')).toHaveLength(1)
  })
  it('a full day ends one minute before midnight', () => {
    const [b] = absenceBusy(absencesOn('2026-12-04', TZ, rows, barbers), 'anwar')
    expect(b.ends_at).toBe('2026-12-04T22:59:00.000Z')
  })
})

describe('affectedBy', () => {
  const appts = [
    { id: 'a', starts_at: '2026-12-05T13:30:00.000Z', ends_at: '2026-12-05T14:00:00.000Z', status: 'confirmed', employee_id: 'firas' },
    { id: 'b', starts_at: '2026-12-05T13:30:00.000Z', ends_at: '2026-12-05T14:00:00.000Z', status: 'confirmed', employee_id: 'anwar' },
    { id: 'c', starts_at: '2026-12-05T16:00:00.000Z', ends_at: '2026-12-05T16:30:00.000Z', status: 'confirmed', employee_id: 'firas' },
    { id: 'd', starts_at: '2026-12-05T14:00:00.000Z', ends_at: '2026-12-05T14:30:00.000Z', status: 'cancelled', employee_id: 'firas' },
  ]
  it("Firas' absence: only his open visits inside it", () => {
    expect(affectedBy(appts, rows[1]).map((a) => a.id)).toEqual(['a'])
  })
  it('shop closure: everyone', () => {
    expect(affectedBy(appts, { employee_id: null, starts_at: '2026-12-05T00:00:00.000Z', ends_at: '2026-12-06T00:00:00.000Z' }).map((a) => a.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('absenceMessage', () => {
  it('barber away', () => {
    expect(absenceMessage({ name: 'Malik', when: 'samedi 5 déc. à 14:30', shop: 'Anwar Salon', link: 'https://x/book/k6', barber: 'Firas' }))
      .toBe('Bonjour Malik, désolé : Firas sera absent pour votre rendez-vous du samedi 5 déc. à 14:30 chez Anwar Salon. Choisissez un autre créneau ici : https://x/book/k6 — ou répondez à ce message. Merci !')
  })
  it('shop closed', () => {
    expect(absenceMessage({ name: null, when: 'jeudi', shop: 'S', link: 'L', barber: null })).toContain('Bonjour, désolé : le salon sera fermé')
  })
})
