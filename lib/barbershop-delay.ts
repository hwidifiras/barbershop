// Estimated delay of a barber's day (docs/barbershop-mode/SPEC.md 4.16). Pure, unit-tested in
// tests/unit/barbershop-delay.spec.ts. The barber does nothing new: the estimate starts from the moment the
// last visit was closed ("Encaisser", "Terminé" or "Absent", stored by the database in `closed_at`) and
// chains the remaining appointments of the day with their booked durations.

export interface DelayAppt {
  id: string
  starts_at: string
  ends_at: string
  status: string
  closed_at: string | null
}

export interface DelayResult {
  /** Estimated start of each still-open appointment (ms), keyed by id. */
  start: Record<string, number>
  /** Minutes between the booked time and the estimated start (never negative). */
  delayMin: Record<string, number>
  /** True when the barber seems to have stopped closing visits: estimates are then hidden. */
  stale: boolean
}

const MIN = 60_000
/** A visit that should have started this long ago and is still open means the barber forgot to close it. */
export const STALE_AFTER_MIN = 90
/** A cut running past its booked length is assumed to end this many minutes from now. */
const OVERRUN_MIN = 5
/** Delays below this are normal life and never shown. */
export const SHOW_FROM_MIN = 15
/** The client is told to arrive this much before the estimated start, so the barber never waits. */
export const ARRIVE_MARGIN_MIN = 10

/** One-tap WhatsApp "petit retard" on Today: built, switched on after the first pilot (owner's decision). */
export const DELAY_WHATSAPP_ENABLED = false

const OPEN = new Set(['pending', 'confirmed'])
const SKIP = new Set(['cancelled', 'no_show'])

/** One barber's appointments of one day (any order). */
export function estimateDelays(appts: DelayAppt[], nowMs: number): DelayResult {
  const day = appts
    .filter((a) => !SKIP.has(a.status))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  const start: Record<string, number> = {}
  const delayMin: Record<string, number> = {}
  let free: number | null = null // when the barber is (estimated to be) free again
  let stale = false

  for (const a of day) {
    const booked = Date.parse(a.starts_at)
    const length = Math.max(0, Date.parse(a.ends_at) - booked)
    if (!OPEN.has(a.status)) {
      // Closed (paid / completed): the real end is known. Older rows have no closed_at: use the booked end.
      free = a.closed_at ? Date.parse(a.closed_at) : booked + length
      continue
    }
    const s = Math.max(booked, free ?? booked)
    if (s <= nowMs - STALE_AFTER_MIN * MIN) stale = true
    // Started (or should have): if it is running past its length, it ends a little after now.
    const end = s <= nowMs ? Math.max(s + length, nowMs + OVERRUN_MIN * MIN) : s + length
    start[a.id] = s
    delayMin[a.id] = Math.max(0, Math.round((s - booked) / MIN))
    free = end
  }
  return { start, delayMin, stale }
}

/**
 * What a client may be shown: null below the threshold or when the data is stale; otherwise the delay
 * rounded to 5 minutes and the time to arrive (estimated start minus the margin, never before the booking,
 * rounded down to 5 minutes).
 */
export function delayNotice(result: DelayResult, appt: { id: string; starts_at: string }): { minutes: number; arriveAt: number } | null {
  if (result.stale) return null
  const d = result.delayMin[appt.id]
  if (d === undefined || d < SHOW_FROM_MIN) return null
  const booked = Date.parse(appt.starts_at)
  const arrive = Math.max(booked, result.start[appt.id] - ARRIVE_MARGIN_MIN * MIN)
  return { minutes: Math.round(d / 5) * 5, arriveAt: Math.floor(arrive / (5 * MIN)) * 5 * MIN }
}
