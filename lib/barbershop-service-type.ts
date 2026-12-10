// How a client books a service (SCOPE.md §6.3 block 2, step S2, SPEC 4.40). One question instead of two:
// the three choices are exactly what services.kind + services.bookable_alone already store, with clearer names.
// No migration, and nothing changes on a booking page: only Réglages → Services shows the new words.
//
//   base            = kind 'main'                              (Coupe, Coupe enfant)
//   extra_or_alone  = kind 'supplement', bookable_alone true   (Barbe, Brushing, Soin visage)
//   extra_only      = kind 'supplement', bookable_alone false  (Masque, Wax)

import { sizesFor, type RhythmChoice } from '@/lib/barbershop-rhythm'

export type ServiceType = 'base' | 'extra_or_alone' | 'extra_only'
export const SERVICE_TYPES: readonly ServiceType[] = ['base', 'extra_or_alone', 'extra_only']

/** An extra may always last 15 min, whatever the rhythm (Dali's barbe in a 30-min rhythm). */
export const EXTRA_SHORT = 15

export function typeOf(s: { kind: string; bookable_alone: boolean }): ServiceType {
  if (s.kind !== 'supplement') return 'base'
  return s.bookable_alone ? 'extra_or_alone' : 'extra_only'
}

export function typeFields(t: ServiceType): { kind: 'main' | 'supplement'; bookable_alone: boolean } {
  if (t === 'base') return { kind: 'main', bookable_alone: false }
  return { kind: 'supplement', bookable_alone: t === 'extra_or_alone' }
}

/** The durations offered for a type (null = typed, "Libre"): the rhythm's sizes, plus 15 min for an extra. */
export function sizesForType(choice: RhythmChoice | 'custom', t: ServiceType): number[] | null {
  const sizes = sizesFor(choice)
  if (!sizes) return null
  if (t === 'base' || sizes.includes(EXTRA_SHORT)) return sizes
  return [EXTRA_SHORT, ...sizes]
}

/** Whether a duration follows the rhythm for this type (always true in "Libre"). */
export function fitsType(choice: RhythmChoice | 'custom', t: ServiceType, duration: number): boolean {
  const sizes = sizesForType(choice, t)
  return !sizes || sizes.includes(duration)
}

/**
 * When an extra becomes a base service it can no longer be "included" in another one: the services whose
 * "Inclut déjà" list it, with that list cleaned. Empty when nothing to change.
 */
export function includesToClean<T extends { id: string; includes: string[] }>(services: T[], becameBaseId: string): { id: string; includes: string[] }[] {
  return services
    .filter((s) => s.id !== becameBaseId && s.includes.includes(becameBaseId))
    .map((s) => ({ id: s.id, includes: s.includes.filter((x) => x !== becameBaseId) }))
}

/** No base service but some "Extra seulement": those can never be booked (nothing to add them to). */
export function missingBase(services: { kind: string; bookable_alone: boolean; is_active?: boolean }[]): boolean {
  const active = services.filter((s) => s.is_active !== false)
  return !active.some((s) => typeOf(s) === 'base') && active.some((s) => typeOf(s) === 'extra_only')
}
