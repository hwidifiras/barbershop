import { describe, it, expect } from 'vitest'
import { describeRhythm, intervalDays, nextOccurrence, recurringMessage, unitOf } from '@/lib/barbershop-recurring'

describe('rhythm', () => {
  it('weeks and days', () => {
    expect(intervalDays(1, 'weeks')).toBe(7)
    expect(intervalDays(10, 'days')).toBe(10)
    expect(unitOf(14)).toEqual({ every: 2, unit: 'weeks' })
    expect(unitOf(10)).toEqual({ every: 10, unit: 'days' })
  })
  it('describes in French (2026-12-05 is a Saturday)', () => {
    expect(describeRhythm('2026-12-05', 7, '10:00:00')).toBe('chaque samedi à 10:00')
    expect(describeRhythm('2026-12-05', 14, '14:00')).toBe('toutes les 2 semaines, le samedi à 14:00')
    expect(describeRhythm('2026-12-05', 10, '18:00')).toBe('tous les 10 jours à 18:00')
  })
  it('next occurrence', () => {
    expect(nextOccurrence('2026-12-05', 7, '2026-12-01')).toBe('2026-12-05')
    expect(nextOccurrence('2026-12-05', 7, '2026-12-06')).toBe('2026-12-12')
    expect(nextOccurrence('2026-12-05', 10, '2026-12-16')).toBe('2026-12-25')
  })
  it('WhatsApp text', () => {
    expect(recurringMessage({ name: 'Malik', rhythm: 'chaque samedi à 10:00', shop: 'Nouri milano' }))
      .toBe("Bonjour Malik, votre rendez-vous fixe chez Nouri milano : chaque samedi à 10:00. En cas d'empêchement, répondez à ce message. Merci !")
  })
})
