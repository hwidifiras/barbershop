// Fixed hourly slots for online bookings (docs/barbershop-mode/SPEC.md 4.21), decided with the first shop.
// Pure, unit-tested in tests/unit/barbershop-grid.spec.ts; used by the booking page and /api/book.
//
// - Online, a visit starts on the grid: opening time, then every SLOT minutes (9:00, 10:00, 11:00...).
//   One slot = a full cut (45 min) + a 15-min margin.
// - "Express": a visit of 15 min or less booked alone starts in that margin, at x:45, never on the hour.
// - Overflow: a visit longer than the slot by at most 30 min (coupe complet + soin = 75) keeps ONE slot;
//   the next client waits (the delay estimate tells them). It only blocks its own slot (`blocks_until`).
//   Never two overflows in a row. Longer visits need the whole time free (several slots).
//   The last hour works the same: an overflowing visit there may end after closing (by at most 30 min).
// - The barber's own bookings stay free (any time); they are read here with their real times.
//
// The numbers above (60 / 15 / 30) are the default rhythm. Each shop (or barber) can have its own
// (SPEC 4.30, lib/barbershop-rhythm.ts); every function here takes the rhythm that applies.

import { DEFAULT_RHYTHM, type Rhythm } from './barbershop-rhythm'
import { partsCollide, workParts, type VisitPose } from './barbershop-pose'

/** Does a visit of `duration` min run past its slot but still hold only one slot under this rhythm? */
export function gridOverflows(duration: number, rhythm: Rhythm = DEFAULT_RHYTHM): boolean {
  return duration > rhythm.expressMax && duration > rhythm.slot && duration <= rhythm.slot + rhythm.overflowMax
}

/** A busy range of one barber on one day, in minutes since midnight (shop timezone). */
export interface GridBusy {
  start: number
  /** End used for conflicts: for an overflowing grid visit, the end of its own slot. */
  end: number
  /** This visit overflows into the next slot. */
  overflows: boolean
}

export interface GridDay {
  open: number
  close: number
  breakStart?: number | null
  breakEnd?: number | null
}

const overlaps = (s: number, e: number, b: { start: number; end: number }) => s < b.end && b.start < e

export type GridKind = 'slot' | 'express'

/** Whether a visit of `duration` min may start at `start`, and how it books. */
export function checkGridStart(day: GridDay, busy: GridBusy[], start: number, duration: number, rhythm: Rhythm = DEFAULT_RHYTHM, pose: VisitPose | null = null):
  { ok: true; kind: GridKind; overflows: boolean; blocksUntil: number } | { ok: false; reason: 'off_grid' | 'outside_hours' | 'break' | 'taken' | 'double_overflow' } {
  const { slot, expressMax } = rhythm
  const fromOpen = start - day.open
  if (fromOpen < 0) return { ok: false, reason: 'outside_hours' }
  const express = duration <= expressMax
  const offset = ((fromOpen % slot) + slot) % slot
  if (express ? offset !== slot - expressMax : offset !== 0) return { ok: false, reason: 'off_grid' }

  // SPEC 4.41: a visit with a pose holds its real time (never overflows); only its work parts must be free.
  const overflows = !express && !pose && gridOverflows(duration, rhythm)
  // What this visit holds: its own slot when it overflows, else its real length.
  const holdEnd = overflows ? start + slot : start + duration
  if (holdEnd > day.close) return { ok: false, reason: 'outside_hours' }
  if (day.breakStart != null && day.breakEnd != null && overlaps(start, holdEnd, { start: day.breakStart, end: day.breakEnd })) {
    return { ok: false, reason: 'break' }
  }
  if (pose ? partsCollide(workParts(start, duration, pose), busy) : busy.some((b) => overlaps(start, holdEnd, b))) return { ok: false, reason: 'taken' }

  if (overflows) {
    // Never two overflows in a row: not right after one, not right before one.
    const prevOverflows = busy.some((b) => b.overflows && b.end === start)
    const nextOverflows = busy.some((b) => b.overflows && b.start === start + slot)
    if (prevOverflows || nextOverflows) return { ok: false, reason: 'double_overflow' }
  }
  return { ok: true, kind: express ? 'express' : 'slot', overflows, blocksUntil: holdEnd }
}

const fmt = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Free online start times ("HH:MM") for one barber on one day, grid rules applied. */
export function gridSlots(day: GridDay, busy: GridBusy[], duration: number, opts: { nowMinutes?: number; leadMinutes?: number; rhythm?: Rhythm; pose?: VisitPose | null } = {}): string[] {
  const rhythm = opts.rhythm ?? DEFAULT_RHYTHM
  const { slot, expressMax } = rhythm
  const lead = opts.leadMinutes ?? 30
  const first = duration <= expressMax ? day.open + slot - expressMax : day.open
  const out: string[] = []
  for (let t = first; t < day.close; t += slot) {
    if (opts.nowMinutes !== undefined && t <= opts.nowMinutes + lead) continue
    if (checkGridStart(day, busy, t, duration, rhythm, opts.pose ?? null).ok) out.push(fmt(t))
  }
  return out
}

/** First online start times on an empty morning from 10:00, for the "Rythme du salon" example in Settings. */
export function gridExample(rhythm: Rhythm, duration: number, count = 4): string[] {
  return gridSlots({ open: 600, close: 840 }, [], duration, { rhythm }).slice(0, count)
}
