import { describe, it, expect } from 'vitest'
import { DEFAULT_RHYTHM, RHYTHM_CHOICES, RHYTHM_PRESETS, choiceOf, fitsRhythm, parseRhythm, patchFor, resolveRhythm, sizesFor, starterDuration } from '@/lib/barbershop-rhythm'
import { checkGridStart, gridExample, gridOverflows, gridSlots, type GridBusy } from '@/lib/barbershop-grid'

const m = (hhmm: string) => { const [h, mm] = hhmm.split(':').map(Number); return h * 60 + mm }
const day = { open: m('10:00'), close: m('13:00') }
const visit = (s: string, e: string): GridBusy => ({ start: m(s), end: m(e), overflows: false })
const uni30 = RHYTHM_PRESETS.uniforme_30

describe('rhythm: reading what is stored', () => {
  it('nothing stored = the original 60 / 15 / 30 rule', () => {
    expect(resolveRhythm(null)).toEqual({ slot: 60, expressMax: 15, overflowMax: 30 })
    expect(RHYTHM_PRESETS.une_heure).toEqual(DEFAULT_RHYTHM)
  })
  it('the barber\'s own rhythm wins over the shop\'s, the shop\'s over the default', () => {
    expect(resolveRhythm(uni30, null)).toEqual(uni30)
    expect(resolveRhythm(uni30, RHYTHM_PRESETS.uniforme_20)).toEqual(RHYTHM_PRESETS.uniforme_20)
    expect(resolveRhythm(null, uni30)).toEqual(uni30)
  })
  it('malformed values are ignored, never trusted', () => {
    expect(parseRhythm({ slot: 7, expressMax: 0, overflowMax: 0 })).toBeNull()      // not a 5-min step
    expect(parseRhythm({ slot: 0, expressMax: 0, overflowMax: 0 })).toBeNull()      // would loop forever
    expect(parseRhythm({ slot: 30, expressMax: 20, overflowMax: 0 })).toBeNull()    // express > half a slot
    expect(parseRhythm({ slot: '30', expressMax: 0, overflowMax: 0 })).toBeNull()
    expect(parseRhythm([60, 15, 30])).toBeNull()
    expect(resolveRhythm({ slot: 0 }, 'x')).toEqual(DEFAULT_RHYTHM)
  })
})

describe('grid with the default rhythm is unchanged', () => {
  it('45-min cut on the hour, 15-min beard at x:45, coupe + soin (75) overflows', () => {
    expect(gridSlots(day, [], 45)).toEqual(['10:00', '11:00', '12:00'])
    expect(gridSlots(day, [], 15)).toEqual(['10:45', '11:45', '12:45'])
    expect(gridOverflows(75)).toBe(true)
    expect(gridOverflows(95)).toBe(false)
  })
})

describe('grid with a uniform 30-min rhythm', () => {
  it('every service starts every 30 min, no x:45 express', () => {
    expect(gridSlots(day, [], 30, { rhythm: uni30 })).toEqual(['10:00', '10:30', '11:00', '11:30', '12:00', '12:30'])
    expect(gridSlots(day, [], 15, { rhythm: uni30 })).toEqual(['10:00', '10:30', '11:00', '11:30', '12:00', '12:30'])
  })
  it('a 60-min combo takes two slots and never overflows', () => {
    expect(gridOverflows(60, uni30)).toBe(false)
    const s = gridSlots(day, [visit('11:00', '11:30')], 60, { rhythm: uni30 })
    expect(s).toEqual(['10:00', '11:30', '12:00']) // 12:00-13:00 ends exactly at closing
    expect(checkGridStart(day, [], m('10:15'), 30, uni30)).toEqual({ ok: false, reason: 'off_grid' })
  })
})

describe('Settings → Rythme du salon', () => {
  it('reads the current choice from the two columns', () => {
    expect(choiceOf(false, uni30)).toBe('libre')
    expect(choiceOf(true, null)).toBe('une_heure')
    expect(choiceOf(true, uni30)).toBe('uniforme_30')
    expect(choiceOf(true, { slot: 20, expressMax: 0, overflowMax: 0 })).toBe('uniforme_20')
    expect(choiceOf(true, { slot: 45, expressMax: 10, overflowMax: 15 })).toBe('custom')
  })
  it('saves each choice so that reading it back gives the same choice', () => {
    for (const c of RHYTHM_CHOICES) {
      const p = patchFor(c)
      expect(choiceOf(p.fixed_slots, 'rhythm' in p ? p.rhythm : uni30)).toBe(c)
    }
    expect(patchFor('une_heure')).toEqual({ fixed_slots: true, rhythm: null })
    expect(patchFor('libre')).toEqual({ fixed_slots: false })
  })
  it('example morning shown under each preset', () => {
    expect(gridExample(DEFAULT_RHYTHM, 45)).toEqual(['10:00', '11:00', '12:00', '13:00'])
    expect(gridExample(DEFAULT_RHYTHM, 15)).toEqual(['10:45', '11:45', '12:45', '13:45'])
    expect(gridExample(uni30, 45)).toEqual(['10:00', '10:30', '11:00', '11:30'])
    expect(gridExample(RHYTHM_PRESETS.uniforme_20, 15)).toEqual(['10:00', '10:20', '10:40', '11:00'])
  })
})

describe('step C: service sizes follow the rhythm', () => {
  it('sizes per choice; Libre and custom stay free', () => {
    expect(sizesFor('une_heure')).toEqual([15, 30, 45])
    expect(sizesFor('uniforme_30')).toEqual([30, 60, 90])
    expect(sizesFor('libre')).toBeNull()
    expect(sizesFor('custom')).toBeNull()
  })
  it("Nouri milano's services all fit 1 heure (15, 45, 30, 15, 45)", () => {
    for (const d of [15, 45, 30, 15, 45]) expect(fitsRhythm('une_heure', d)).toBe(true)
    expect(fitsRhythm('une_heure', 25)).toBe(false)
    expect(fitsRhythm('libre', 25)).toBe(true)
  })
  it('first-setup durations: coupe 45 / barbe 15 in 1 heure, one slot (combo two) in 30 / 20 min', () => {
    expect(starterDuration('cut', 'une_heure', 30)).toBe(45)
    expect(starterDuration('beard', 'une_heure', 20)).toBe(15)
    expect(starterDuration('cut', 'uniforme_30', 30)).toBe(30)
    expect(starterDuration('combo', 'uniforme_20', 45)).toBe(40)
    expect(starterDuration('cut', 'libre', 35)).toBe(35)
    for (const k of ['cut', 'beard', 'combo', 'kids', 'shave']) {
      for (const c of ['une_heure', 'uniforme_30', 'uniforme_20'] as const) expect(fitsRhythm(c, starterDuration(k, c, 1))).toBe(true)
    }
  })
})
