import { describe, it, expect } from 'vitest'
import { isValidLogin, loginToEmail, parseRights, signInIdentifier } from '@/lib/barber-access'

describe('barber access', () => {
  it('every right is off unless exactly true', () => {
    expect(parseRights(null)).toEqual({ manage_bookings: false, see_takings: false, own_absences: false, kridi: false, suspended: false })
    expect(parseRights({ see_takings: 'yes', kridi: true }).see_takings).toBe(false)
    expect(parseRights({ kridi: true }).kridi).toBe(true)
  })
  it('login names', () => {
    expect(isValidLogin('Yessine')).toBe(true)
    expect(isValidLogin('ya')).toBe(false)
    expect(isValidLogin('a@b.com')).toBe(false)
    expect(isValidLogin('y h')).toBe(false)
  })
  it('sign-in identifier', () => {
    expect(signInIdentifier(' Yessine ')).toBe(loginToEmail('yessine'))
    expect(signInIdentifier('owner@mail.com')).toBe('owner@mail.com')
  })
})
