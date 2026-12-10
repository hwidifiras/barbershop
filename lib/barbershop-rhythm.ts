// Shop rhythm for fixed online slots (docs/barbershop-mode/SPEC.md 4.30). Pure and unit-tested.
//
// A rhythm is three numbers used by the grid rules (lib/barbershop-grid.ts):
//   slot        - minutes between two online start times (60 = 10:00, 11:00, 12:00...)
//   expressMax  - a visit this short or shorter, booked alone, starts in the margin at the end of a slot
//                 (15 -> x:45). 0 = no express visits.
//   overflowMax - a visit may run past its slot by this much and still hold only one slot. 0 = never.
//
// One rhythm per shop (businesses.rhythm). A barber may have his own (employees.rhythm): a hidden setting,
// not shown in the app yet, read the same way. Nothing stored = DEFAULT_RHYTHM, the rule Nouri milano
// chose on 2026-11-30 (one full cut of 45 min + a 15-min margin per hour).

// A type (not an interface) so it can be saved as jsonb directly.
export type Rhythm = {
  slot: number
  expressMax: number
  overflowMax: number
}

export const DEFAULT_RHYTHM: Rhythm = { slot: 60, expressMax: 15, overflowMax: 30 }

/** The ready-made rhythms a shop can pick. `libre` (no grid) is fixed_slots = false, so it is not here. */
export const RHYTHM_PRESETS = {
  une_heure: DEFAULT_RHYTHM,
  uniforme_30: { slot: 30, expressMax: 0, overflowMax: 0 },
  uniforme_20: { slot: 20, expressMax: 0, overflowMax: 0 },
} as const satisfies Record<string, Rhythm>

export type RhythmPreset = keyof typeof RHYTHM_PRESETS

const isStep = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max && n % 5 === 0

/** A stored rhythm (jsonb) if it is complete and sensible, else null. Never trusts the shape. */
export function parseRhythm(raw: unknown): Rhythm | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (!isStep(r.slot, 15, 120)) return null
  if (!isStep(r.expressMax, 0, Math.floor(r.slot / 2))) return null
  if (!isStep(r.overflowMax, 0, r.slot)) return null
  return { slot: r.slot, expressMax: r.expressMax, overflowMax: r.overflowMax }
}

/** The rhythm that applies: the barber's own, else the shop's, else the default. */
export function resolveRhythm(shopRhythm: unknown, barberRhythm?: unknown): Rhythm {
  return parseRhythm(barberRhythm) ?? parseRhythm(shopRhythm) ?? DEFAULT_RHYTHM
}

/** What the owner picks in Settings → "Rythme du salon": a preset, or `libre` (no grid at all). */
export type RhythmChoice = RhythmPreset | 'libre'
export const RHYTHM_CHOICES: readonly RhythmChoice[] = ['une_heure', 'uniforme_30', 'uniforme_20', 'libre']

const same = (a: Rhythm, b: Rhythm) => a.slot === b.slot && a.expressMax === b.expressMax && a.overflowMax === b.overflowMax

/** The choice a shop is on now; `custom` when its stored rhythm is none of the presets (set by support). */
export function choiceOf(fixedSlots: boolean | null | undefined, shopRhythm: unknown): RhythmChoice | 'custom' {
  if (!fixedSlots) return 'libre'
  const r = resolveRhythm(shopRhythm)
  const hit = (Object.keys(RHYTHM_PRESETS) as RhythmPreset[]).find((k) => same(RHYTHM_PRESETS[k], r))
  return hit ?? 'custom'
}

/**
 * The columns to save for a choice. `une_heure` stores NULL (= the default rule, like every shop before 4.30);
 * `libre` only turns the grid off and keeps the stored rhythm for when the owner comes back.
 */
export function patchFor(choice: RhythmChoice): { fixed_slots: boolean; rhythm?: Rhythm | null } {
  if (choice === 'libre') return { fixed_slots: false }
  if (choice === 'une_heure') return { fixed_slots: true, rhythm: null }
  return { fixed_slots: true, rhythm: { ...RHYTHM_PRESETS[choice] } }
}

/**
 * Step C: the service durations a choice allows, shortest first (null = free, typed). In "1 heure": court 15
 * (barbe, brushing, cire), soin 30, long 45 (coupe complète). In 30 / 20 min: one, two or three slots.
 */
export function sizesFor(choice: RhythmChoice | 'custom'): number[] | null {
  if (choice === 'une_heure') return [15, 30, 45]
  if (choice === 'uniforme_30') return [30, 60, 90]
  if (choice === 'uniforme_20') return [20, 40, 60]
  return null
}

/** Whether a service of `duration` min follows the shop's rhythm (always true in Libre). */
export function fitsRhythm(choice: RhythmChoice | 'custom', duration: number): boolean {
  const sizes = sizesFor(choice)
  return !sizes || sizes.includes(duration)
}

/** First-setup starter services: their duration in a preset (owner's direction: coupe 45, barbe 15 in 1 heure). */
const ONE_HOUR_STARTERS: Record<string, number> = { cut: 45, beard: 15, combo: 45, kids: 45, shave: 15 }

export function starterDuration(key: string, choice: RhythmChoice, typed: number): number {
  if (choice === 'une_heure') return ONE_HOUR_STARTERS[key] ?? 45
  if (choice === 'uniforme_30' || choice === 'uniforme_20') {
    const slot = RHYTHM_PRESETS[choice].slot
    return key === 'combo' ? slot * 2 : slot
  }
  return typed
}
