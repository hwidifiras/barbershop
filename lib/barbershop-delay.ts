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
  /** SPEC 4.41: the waiting window inside the visit (the barber is free then). Absent = one block. */
  pose_from?: string | null
  pose_until?: string | null
}

export interface DelayResult {
  /** Estimated start of each still-open appointment (ms), keyed by id. */
  start: Record<string, number>
  /** Minutes between the booked time and the estimated start (never negative). */
  delayMin: Record<string, number>
  /** True when the barber seems to have stopped closing visits: estimates are then hidden. */
  stale: boolean
  /** After each visit of the day (booked start order): when the barber is (estimated to be) free again. */
  checkpoints: Checkpoint[]
}

export interface Checkpoint { start: number; freeAt: number }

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
  // A visit with a pose is two work parts (SPEC 4.41): the barber is free in between, so the visits booked
  // inside the pose are not pushed back. Without a pose: one part, exactly as before.
  type Part = { a: DelayAppt; booked: number; length: number; second: boolean; poseLen: number }
  const parts: Part[] = []
  for (const a of appts) {
    if (SKIP.has(a.status)) continue
    const booked = Date.parse(a.starts_at)
    const end = Date.parse(a.ends_at)
    const pf = a.pose_from ? Date.parse(a.pose_from) : NaN
    const pu = a.pose_until ? Date.parse(a.pose_until) : NaN
    if (pf > booked && pu > pf && end > pu) {
      parts.push({ a, booked, length: pf - booked, second: false, poseLen: pu - pf })
      parts.push({ a, booked: pu, length: end - pu, second: true, poseLen: 0 })
    } else {
      parts.push({ a, booked, length: Math.max(0, end - booked), second: false, poseLen: 0 })
    }
  }
  parts.sort((x, y) => x.booked - y.booked)
  const start: Record<string, number> = {}
  const delayMin: Record<string, number> = {}
  const poseEnds: Record<string, number> = {} // when the client's pose ends (estimated), for the second part
  let free: number | null = null // when the barber is (estimated to be) free again
  let stale = false
  const checkpoints: Checkpoint[] = []

  for (const { a, booked, length, second, poseLen } of parts) {
    if (!OPEN.has(a.status)) {
      // Closed (paid / completed): the real end is known. Older rows have no closed_at: use the booked end.
      // With a pose, the first part is assumed on time; closed_at is the end of the second part.
      free = poseLen ? booked + length : a.closed_at ? Date.parse(a.closed_at) : booked + length
      checkpoints.push({ start: booked, freeAt: free })
      continue
    }
    // The second part cannot start before the client's pose is over.
    const earliest = second ? Math.max(booked, poseEnds[a.id] ?? booked) : booked
    const s = Math.max(earliest, free ?? earliest)
    if (s <= nowMs - STALE_AFTER_MIN * MIN) stale = true
    // Started (or should have): if it is running past its length, it ends a little after now.
    const end = s <= nowMs ? Math.max(s + length, nowMs + OVERRUN_MIN * MIN) : s + length
    if (!second) {
      start[a.id] = s
      delayMin[a.id] = Math.max(0, Math.round((s - booked) / MIN))
      if (poseLen) poseEnds[a.id] = end + poseLen
    }
    free = end
    checkpoints.push({ start: booked, freeAt: free })
  }
  return { start, delayMin, stale, checkpoints }
}

/**
 * Finished visits are never counted for the public (owner's rule, 2026-12-06): clients must not work out how
 * much the barber made today. One or many, the page always gets the same 2 ticks; none before the first one.
 */
export const DONE_SHOWN = 2
const doneShown = (closed: number) => (closed > 0 ? DONE_SHOWN : 0)

/**
 * The line in front of one client today (SPEC 4.17), counts only, never who: `done` = DONE_SHOWN once a visit
 * was closed today (never the real number),
 * `current` whether someone is in the chair now ('you' when it is this client), `ahead` the open visits
 * still before this one. Null when the data is stale or the appointment is not open today.
 */
export interface ClientQueue { done: number; current: 'you' | 'other' | null; ahead: number }

function dayOrder(appts: DelayAppt[]): DelayAppt[] {
  return appts
    .filter((a) => !SKIP.has(a.status))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
}

/** The open visit that is (estimated to be) in the chair now; at most one, since estimates chain. */
function inChair(day: DelayAppt[], result: DelayResult, nowMs: number): string | null {
  for (const a of day) {
    if (OPEN.has(a.status) && result.start[a.id] !== undefined && result.start[a.id] <= nowMs) return a.id
  }
  return null
}

export function queueFor(appts: DelayAppt[], nowMs: number, apptId: string): ClientQueue | null {
  const result = estimateDelays(appts, nowMs)
  if (result.stale) return null
  const day = dayOrder(appts)
  const idx = day.findIndex((a) => a.id === apptId)
  if (idx < 0 || !OPEN.has(day[idx].status)) return null
  const chair = inChair(day, result, nowMs)
  const done = doneShown(day.filter((a) => !OPEN.has(a.status)).length)
  const ahead = day.slice(0, idx).filter((a) => OPEN.has(a.status) && a.id !== chair).length
  const current = chair === apptId ? 'you' : chair && day.findIndex((a) => a.id === chair) < idx ? 'other' : null
  return { done, current, ahead }
}

/**
 * One barber's shop floor right now, for the public booking page (SPEC 4.17, its own switch): whether visits
 * were done today (DONE_SHOWN, never the real number), whether someone is in the chair, how many booked clients are already due and waiting, and the
 * estimated delay of the next one (0 below the threshold). Null when the data is stale.
 */
export interface BarberQueue { done: number; current: boolean; waiting: number; delayMin: number }

export function queueNow(appts: DelayAppt[], nowMs: number): BarberQueue | null {
  const result = estimateDelays(appts, nowMs)
  if (result.stale) return null
  const day = dayOrder(appts)
  const chair = inChair(day, result, nowMs)
  const open = day.filter((a) => OPEN.has(a.status) && a.id !== chair)
  const waiting = open.filter((a) => Date.parse(a.starts_at) <= nowMs).length
  const next = open[0]
  const d = next ? result.delayMin[next.id] ?? 0 : 0
  return {
    done: doneShown(day.length - day.filter((a) => OPEN.has(a.status)).length),
    current: chair !== null,
    waiting,
    delayMin: d >= SHOW_FROM_MIN ? Math.round(d / 5) * 5 : 0,
  }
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

/**
 * New booking today (SPEC 4.19): how late a free slot would start, from the barber's day so far. The
 * barber is free again after the last visit booked before the slot; gaps absorb a delay. Rounded to
 * 5 min; 0 below the 15-min threshold. `checkpoints` null (stale or switch off) = 0.
 */
export function slotDelayMin(checkpoints: Checkpoint[] | null, slotMs: number): number {
  if (!checkpoints) return 0
  let freeAt: number | null = null
  for (const c of checkpoints) if (c.start < slotMs) freeAt = c.freeAt
  if (freeAt === null) return 0
  const d = Math.round((freeAt - slotMs) / MIN)
  return d >= SHOW_FROM_MIN ? Math.round(d / 5) * 5 : 0
}

/** Checkpoints for the booking page, or null when the estimate is not reliable. */
export function bookingCheckpoints(appts: DelayAppt[], nowMs: number): Checkpoint[] | null {
  const r = estimateDelays(appts, nowMs)
  return r.stale ? null : r.checkpoints
}

/**
 * Late close (SPEC 4.19): Terminé / Encaisser tapped 15+ min after the planned end. The barber says when
 * the client really finished, so a forgotten tap is not taken for a delay.
 */
export const ASK_END_AFTER_MIN = 15

export function needsEndTimeQuestion(a: { status: string; ends_at: string }, nowMs: number): boolean {
  return OPEN.has(a.status) && nowMs - Date.parse(a.ends_at) >= ASK_END_AFTER_MIN * MIN
}

export type EndChoice = 'onTime' | 'custom' | 'now'

/** The answers offered: on time (planned end), another time the barber types (only if after the planned end), now. */
export function endTimeChoices(endsAt: string, nowMs: number): { key: EndChoice; atMs: number }[] {
  const end = Date.parse(endsAt)
  const out: { key: EndChoice; atMs: number }[] = [{ key: 'onTime', atMs: end }]
  // atMs of 'custom' = the time pre-filled in the box (10 min ago).
  if (nowMs - 10 * MIN > end) out.push({ key: 'custom', atMs: nowMs - 10 * MIN })
  out.push({ key: 'now', atMs: nowMs })
  return out
}

/**
 * "Autre heure": the HH:MM the barber typed (shop time, today) as a timestamp. null if it is later than now
 * (a finish cannot be in the future). Counted back from now so it needs no time-zone table.
 */
export function customEndMs(nowMs: number, hhmm: string, timezone: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m) return null
  const picked = Number(m[1]) * 60 + Number(m[2])
  if (Number(m[1]) > 23 || Number(m[2]) > 59) return null
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date(nowMs))
  const h = Number(parts.find((p) => p.type === 'hour')?.value) % 24
  const mi = Number(parts.find((p) => p.type === 'minute')?.value)
  const diff = picked - (h * 60 + mi)
  if (diff > 0) return null
  return Math.floor(nowMs / MIN) * MIN + diff * MIN
}
