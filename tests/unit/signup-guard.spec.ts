import { describe, it, expect } from 'vitest'
import { isSpamName } from '@/lib/signup-guard'

describe('isSpamName', () => {
  it('refuses the spam seen on the site', () => {
    expect(isSpamName('3k FREE CODE!. GET BONUS >> https://www.google.com/share.google?q=x')).toBe(true)
    expect(isSpamName('Win at example.top now')).toBe(true)
  })
  it('keeps real shop names', () => {
    for (const n of ['Nouri milano', 'anwar salon', 'Salon Dali jz', "L'atelier n°1", 'Coiffure M. Ali', 'Barber & Co.'])
      expect(isSpamName(n)).toBe(false)
  })
})
