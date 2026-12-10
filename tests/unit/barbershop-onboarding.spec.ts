import { describe, it, expect } from 'vitest'
import { BARBERSHOP_LOCALE, barbershopHourRows, barbershopModules, starterServiceRows } from '@/lib/barbershop-onboarding'

describe('BARBERSHOP_LOCALE', () => {
  it('is Tunisian dinars on Tunis time', () => {
    expect(BARBERSHOP_LOCALE).toEqual({ currency: 'TND', timezone: 'Africa/Tunis' })
  })
})

describe('barbershopModules', () => {
  it('leaves Products off unless the shop sells them', () => {
    expect(barbershopModules(false)).toEqual(['bookings', 'crm', 'pos', 'notifications'])
    expect(barbershopModules(true)).toContain('inventory')
  })
})

describe('barbershopHourRows', () => {
  it('opens every day (closing is the owner choice; barber days off are set per barber)', () => {
    const rows = barbershopHourRows('b1')
    expect(rows).toHaveLength(7)
    expect(rows.filter((r) => r.is_open).map((r) => r.day_of_week)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})

describe('starterServiceRows', () => {
  it('takes names from the list, not from the browser', () => {
    expect(starterServiceRows('b1', [{ key: 'cut', price: 18, duration: 30 }])).toEqual([
      { business_id: 'b1', name: 'Coupe', price: 18, duration_min: 30, kind: 'main', category_key: 'coupes', category: 'Coupes' },
    ])
  })
  it('sorts every starter into a fixed category (SPEC 4.39)', () => {
    const rows = starterServiceRows('b1', [
      { key: 'beard', price: 10, duration: 15 }, { key: 'kids', price: 10, duration: 30 }, { key: 'shave', price: 10, duration: 30 },
    ])
    expect(rows.map((r) => [r.name, r.category_key, r.category])).toEqual([
      ['Barbe', 'barbe', 'Barbe & rasage'], ['Coupe enfant', 'enfants', 'Enfants'], ['Rasage', 'barbe', 'Barbe & rasage'],
    ])
  })
  it('drops unknown keys and invalid values', () => {
    expect(starterServiceRows('b1', [
      { key: 'nope', price: 10, duration: 20 },
      { key: 'cut', price: 0, duration: 30 },
      { key: 'beard', price: 10, duration: 2 },
      { key: 'shave', price: Number.NaN, duration: 30 },
    ])).toEqual([])
  })
  it('creates nothing when the step is skipped', () => {
    expect(starterServiceRows('b1', [])).toEqual([])
  })
})
