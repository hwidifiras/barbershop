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

export interface Rhythm {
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
