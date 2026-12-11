import { describe, it, expect } from 'vitest'
import { waText, waLink, kindsFor, toConfirm, whenWord, timeWord } from '@/lib/barbershop-wa-manual'

const tz = 'Africa/Tunis' // UTC+1
const now = Date.parse('2026-12-11T10:00:00Z') // 11:00 in Tunis, Friday
const o = (startsAt: string | null) => ({ name: 'Adam Ben Ali', shop: 'Daly coiff', startsAt, nowMs: now, timezone: tz })

describe('manual WhatsApp texts (SPEC 4.43)', () => {
  it('says aujourd’hui / demain / the date, in the shop time zone', () => {
    expect(whenWord('2026-12-11T15:00:00Z', now, tz)).toBe('aujourd’hui')
    expect(whenWord('2026-12-11T23:30:00Z', now, tz)).toBe('demain') // 00:30 on the 12th in Tunis
    expect(whenWord('2026-12-15T09:00:00Z', now, tz)).toBe('mardi 15 décembre')
    expect(timeWord('2026-12-11T15:00:00Z', tz)).toBe('16h00')
  })
  it('writes the confirmation, reminder and delay with the first name', () => {
    expect(waText('confirm', o('2026-12-12T13:30:00Z'))).toBe('Bonjour Adam, votre rendez-vous chez Daly coiff est bien confirmé : demain à 14h30. À bientôt !')
    expect(waText('reminder', o('2026-12-12T13:30:00Z'))).toBe('Bonjour Adam, petit rappel : vous avez rendez-vous demain à 14h30 chez Daly coiff. À bientôt !')
    expect(waText('late', o('2026-12-11T15:00:00Z'))).toContain('rendez-vous de 16h00 commencera')
    expect(waText('free', o(null))).toBe('Bonjour Adam, ')
    expect(waText('free', { ...o(null), name: '' })).toBe('Bonjour, ')
  })
  it('makes a wa.me link, or none without a usable phone', () => {
    expect(waLink('+216 20 123 456', 'free', o(null))).toBe('https://wa.me/21620123456?text=Bonjour%20Adam%2C%20')
    expect(waLink(null, 'free', o(null))).toBeNull()
  })
  it('offers only the texts that fit the visit', () => {
    expect(kindsFor('2026-12-12T13:30:00Z', now, tz)).toEqual(['confirm', 'reminder', 'free'])
    expect(kindsFor('2026-12-11T15:00:00Z', now, tz)).toEqual(['confirm', 'reminder', 'late', 'free'])
    expect(kindsFor('2026-12-11T09:30:00Z', now, tz)).toEqual(['late', 'free'])
    expect(kindsFor('2026-12-10T09:30:00Z', now, tz)).toEqual(['free'])
    expect(kindsFor(null, now, tz)).toEqual(['free'])
  })
})

describe('bookings to confirm', () => {
  const a = (id: string, o: Partial<{ starts_at: string; status: string; source: string; created_at: string }>) => ({
    id, employee_id: null, starts_at: '2026-12-12T09:00:00Z', status: 'confirmed', source: 'online', created_at: '2026-12-11T08:00:00Z', ...o,
  })
  it('keeps upcoming online bookings received in the last 3 days, earliest first', () => {
    const list = toConfirm([
      a('later', { starts_at: '2026-12-14T09:00:00Z' }),
      a('soon', {}),
      a('manual', { source: 'manual' }),
      a('past', { starts_at: '2026-12-11T08:00:00Z' }),
      a('cancelled', { status: 'cancelled' }),
      a('old', { created_at: '2026-12-07T08:00:00Z' }),
    ], now)
    expect(list.map((x) => x.id)).toEqual(['soon', 'later'])
  })
})
