import { describe, expect, it } from 'vitest'
import { defaultBarberId } from '@/lib/barbershop-default-barber'

const barbers = [
  { id: 'yessine', created_at: '2026-11-29T22:36:01Z' },
  { id: 'anoir', created_at: '2026-11-29T22:23:45Z' },
]

describe('defaultBarberId', () => {
  it('no setting: the first barber created (the owner)', () => expect(defaultBarberId(null, barbers)).toBe('anoir'))
  it('a chosen barber', () => expect(defaultBarberId('yessine', barbers)).toBe('yessine'))
  it('"Premier disponible"', () => expect(defaultBarberId('any', barbers)).toBe(''))
  it('a barber who left: back to the owner', () => expect(defaultBarberId('gone', barbers)).toBe('anoir'))
  it('no barber', () => expect(defaultBarberId(null, [])).toBe(''))
})
