import { describe, it, expect } from 'vitest'
import { shortName } from '@/lib/barbershop-name'

describe('shortName', () => {
  it('first name + initial', () => expect(shortName('Firas Houidi')).toBe('Firas H'))
  it('first name + initials of the rest', () => expect(shortName('Mohamed Amine kassis')).toBe('Mohamed AK'))
  it('one word stays as is', () => expect(shortName('Anwar')).toBe('Anwar'))
  it('extra spaces are ignored', () => expect(shortName('  Anwar   madhioub ')).toBe('Anwar M'))
  it('empty', () => expect(shortName('')).toBe(''))
})
