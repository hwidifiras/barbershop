import { describe, it, expect } from 'vitest'
import { isValidLogin, loginToEmail, parseRights, passwordProblem, signInIdentifier } from '@/lib/barber-access'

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

describe('barber passwords', () => {
  it('too short', () => {
    expect(passwordProblem('abc123', 'yessine')).toBe('too_short')
  })
  it('common, repeated or digits-only passwords are refused', () => {
    expect(passwordProblem('Password123', 'yessine')).toBe('too_common')
    expect(passwordProblem('12345678', 'yessine')).toBe('too_common')
    expect(passwordProblem('aaaaaaaa', 'yessine')).toBe('too_common')
    expect(passwordProblem('849302716', 'yessine')).toBe('too_common')
  })
  it('the login or the first name, even with digits after it, is refused', () => {
    expect(passwordProblem('yessine2024', 'Yessine')).toBe('same_as_login')
    expect(passwordProblem('Yessine H', 'yes.h', 'Yessine H')).toBe('same_as_login')
    expect(passwordProblem('anoir.anoir', 'anoir.anoir')).toBe('same_as_login')
    expect(passwordProblem('yessine2024', 'yes.h', 'Yessine H')).toBe('same_as_login')
    expect(passwordProblem('Yessine12', 'barber1', 'Yessine')).toBe('same_as_login')
  })
  it('a reasonable password passes', () => {
    expect(passwordProblem('Tr0ubadour-sel42', 'yessine', 'Yessine H')).toBeNull()
    expect(passwordProblem('mon chat mange du pain', 'yessine')).toBeNull()
  })
})
