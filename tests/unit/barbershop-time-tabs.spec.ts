// SPEC 4.31: Matin / Après-midi / Soir tabs on the booking page (option, off by default).
import { describe, expect, it } from 'vitest'
import { groupByDayPart, partsWithSlots, shownPart } from '@/lib/barbershop-slots'

describe('time tabs (SPEC 4.31)', () => {
  const day = groupByDayPart(['09:00', '11:30', '12:00', '16:30', '17:00', '19:30'])

  it('lists only the parts of the day that have free times, in day order', () => {
    expect(partsWithSlots(day)).toEqual(['morning', 'afternoon', 'evening'])
    expect(partsWithSlots(groupByDayPart(['18:00', '10:00']))).toEqual(['morning', 'evening'])
    expect(partsWithSlots(groupByDayPart([]))).toEqual([])
  })

  it('opens on the first part with times', () => {
    expect(shownPart(groupByDayPart(['14:00', '18:00']), null, '')).toBe('afternoon')
  })

  it('keeps the tab the client picked while it still has times', () => {
    expect(shownPart(day, 'evening', '')).toBe('evening')
    expect(shownPart(groupByDayPart(['10:00']), 'evening', '')).toBe('morning') // new day without evening times
  })

  it('shows the tab of the chosen time ("Prochaine dispo" may pick a time in another part)', () => {
    expect(shownPart(day, null, '19:30')).toBe('evening')
  })

  it('has no tab on a full day', () => {
    expect(shownPart(groupByDayPart([]), 'morning', '10:00')).toBeNull()
  })
})
