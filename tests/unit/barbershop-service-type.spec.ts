import { describe, it, expect } from 'vitest'
import { EXTRA_SHORT, fitsType, includesToClean, missingBase, sizesForType, typeFields, typeOf, SERVICE_TYPES } from '@/lib/barbershop-service-type'
import { sizeName } from '@/components/barbershop/duration-sizes'
import { gridSlots } from '@/lib/barbershop-grid'
import { RHYTHM_PRESETS } from '@/lib/barbershop-rhythm'

const svc = (name: string, kind: string, bookable_alone: boolean) => ({ name, kind, bookable_alone })

describe('service type (SPEC 4.40): same data, clearer words', () => {
  it('round-trips every type through the stored fields', () => {
    for (const t of SERVICE_TYPES) expect(typeOf(typeFields(t))).toBe(t)
  })
  it('a main service is a base, whatever its old "réservable seul" value', () => {
    expect(typeOf(svc('Coupe', 'main', true))).toBe('base')
    expect(typeFields('base')).toEqual({ kind: 'main', bookable_alone: false })
  })
  it("Nouri milano's services keep exactly what they do today", () => {
    const shop = [
      svc('Coupe cheveux', 'main', false), svc('Coupe Complet', 'main', false), svc('Coupe enfants', 'main', false),
      svc('Barbe', 'supplement', true), svc('Brushing', 'supplement', true), svc('Soin de visage', 'supplement', true),
      svc('Masque', 'supplement', false),
    ]
    expect(shop.map((s) => [s.name, typeOf(s)])).toEqual([
      ['Coupe cheveux', 'base'], ['Coupe Complet', 'base'], ['Coupe enfants', 'base'],
      ['Barbe', 'extra_or_alone'], ['Brushing', 'extra_or_alone'], ['Soin de visage', 'extra_or_alone'],
      ['Masque', 'extra_only'],
    ])
    // and saving them back unchanged writes the same fields
    for (const s of shop) expect(typeFields(typeOf(s))).toEqual({ kind: s.kind, bookable_alone: s.kind === 'supplement' && s.bookable_alone })
  })
})

describe('durations by type', () => {
  it('"1 heure" (Nouri milano): 15 / 30 / 45 for every type, unchanged', () => {
    for (const t of SERVICE_TYPES) expect(sizesForType('une_heure', t)).toEqual([15, 30, 45])
  })
  it('30 min (Daly coiff): an extra may last 15 min, a base may not', () => {
    expect(sizesForType('uniforme_30', 'base')).toEqual([30, 60, 90])
    expect(sizesForType('uniforme_30', 'extra_or_alone')).toEqual([EXTRA_SHORT, 30, 60, 90])
    expect(fitsType('uniforme_30', 'extra_or_alone', 15)).toBe(true) // Dali's Barbe / Brushing
    expect(fitsType('uniforme_30', 'base', 15)).toBe(false)
    expect(fitsType('uniforme_30', 'extra_or_alone', 75)).toBe(false) // Protéine pro stays "hors rythme" until S3
  })
  it('20 min: 15 for extras too', () => {
    expect(sizesForType('uniforme_20', 'extra_only')).toEqual([15, 20, 40, 60])
  })
  it('"Libre": typed, anything fits', () => {
    expect(sizesForType('libre', 'extra_only')).toBeNull()
    expect(fitsType('libre', 'base', 37)).toBe(true)
  })
  it('names the sizes: Court first for an extra, then 1, 2, 3 slots', () => {
    const s30 = [15, 30, 60, 90]
    expect(s30.map((_, i) => sizeName(s30, i))).toEqual(['Court', '', '2 créneaux', '3 créneaux'])
    const s20 = [15, 20, 40, 60]
    expect(s20.map((_, i) => sizeName(s20, i))).toEqual(['Court', '', '2 créneaux', '3 créneaux'])
    const base30 = [30, 60, 90]
    expect(base30.map((_, i) => sizeName(base30, i))).toEqual(['', '2 créneaux', '3 créneaux'])
    const h = [15, 30, 45]
    expect(h.map((_, i) => sizeName(h, i))).toEqual(['Court', 'Soin', 'Long'])
  })
  it('in 30 min, coupe 30 + barbe 15 takes the next slot too (no overlap online)', () => {
    const day = { open: 600, close: 720 } // 10:00–12:00
    const r = RHYTHM_PRESETS.uniforme_30
    // a 45-min visit booked at 10:00 holds 10:00–10:45: 10:30 is not offered, 11:00 is
    const busy = [{ start: 600, end: 645, overflows: false }]
    expect(gridSlots(day, busy, 30, { rhythm: r })).toEqual(['11:00', '11:30'])
    // a 15-min barbe alone takes one slot start
    expect(gridSlots(day, [], 15, { rhythm: r })).toEqual(['10:00', '10:30', '11:00', '11:30'])
  })
})

describe('edge cases', () => {
  it('an extra that becomes a base leaves the "Inclut déjà" of others', () => {
    const list = [
      { id: 'coupe', includes: ['masque', 'barbe'] }, { id: 'complet', includes: ['barbe'] }, { id: 'masque', includes: [] },
    ]
    expect(includesToClean(list, 'masque')).toEqual([{ id: 'coupe', includes: ['barbe'] }])
    expect(includesToClean(list, 'nothing')).toEqual([])
  })
  it('warns only when "Extra seulement" services have no base to join', () => {
    expect(missingBase([svc('Masque', 'supplement', false)])).toBe(true)
    expect(missingBase([svc('Barbe', 'supplement', true)])).toBe(false)
    expect(missingBase([svc('Coupe', 'main', false), svc('Masque', 'supplement', false)])).toBe(false)
    expect(missingBase([{ ...svc('Coupe', 'main', false), is_active: false }, svc('Masque', 'supplement', false)])).toBe(true)
    expect(missingBase([])).toBe(false)
  })
})
