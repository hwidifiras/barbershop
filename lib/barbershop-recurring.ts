// "Clients fidèles": a visit that repeats by itself (docs/barbershop-mode/SPEC.md 4.22). Pure helpers,
// tests/unit/barbershop-recurring.spec.ts. The visits themselves are created by the database
// (generate_recurring_bookings, migration 051).

import { addDaysYmd } from '@/lib/barbershop-today'

/** WhatsApp confirmation of a new rhythm: built, switched off until the owner includes WhatsApp. */
export const RECURRING_WHATSAPP_ENABLED = false

export type RhythmUnit = 'weeks' | 'days'

export const intervalDays = (every: number, unit: RhythmUnit) => (unit === 'weeks' ? every * 7 : every)

export function unitOf(days: number): { every: number; unit: RhythmUnit } {
  return days % 7 === 0 ? { every: days / 7, unit: 'weeks' } : { every: days, unit: 'days' }
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
export const weekdayOf = (ymd: string) => DAYS[new Date(`${ymd}T12:00:00Z`).getUTCDay()]

/** "chaque samedi à 10:00", "toutes les 2 semaines, le jeudi à 14:00", "tous les 10 jours à 18:00". */
export function describeRhythm(anchorDate: string, days: number, time: string): string {
  const { every, unit } = unitOf(days)
  const hhmm = time.slice(0, 5)
  if (unit === 'days') return every === 1 ? `chaque jour à ${hhmm}` : `tous les ${every} jours à ${hhmm}`
  if (every === 1) return `chaque ${weekdayOf(anchorDate)} à ${hhmm}`
  return `toutes les ${every} semaines, le ${weekdayOf(anchorDate)} à ${hhmm}`
}

/** The first date of the rhythm on or after `from` (never before the start date). */
export function nextOccurrence(anchorDate: string, days: number, from: string): string {
  let d = anchorDate
  while (d < from) d = addDaysYmd(d, days)
  return d
}

export function recurringMessage(v: { name: string | null; rhythm: string; shop: string }): string {
  const hello = v.name?.trim() ? `Bonjour ${v.name.trim()}` : 'Bonjour'
  return `${hello}, votre rendez-vous fixe chez ${v.shop} : ${v.rhythm}. En cas d'empêchement, répondez à ce message. Merci !`
}
