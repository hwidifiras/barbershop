// One visit a week (docs/barbershop-mode/SPEC.md 4.26), decided with the first shop. Pure, unit-tested in
// tests/unit/barbershop-week-rule.spec.ts; used by /api/book (the only place it is enforced).
//
// For an ONLINE booking of a known phone number, looking at that client's visits within 7 days of the new time
// (before or after it):
// - a move request still waiting      → 'move_pending' (one request at a time);
// - a visit still to come             → 'move': no second booking, the client may only ask to move it;
// - a visit already done (or its time passed) with the SAME main service → 'same_service' (call the salon);
//   another service (a brushing after a coupe) is fine.
// The shop's own bookings (Agenda) are never checked.

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000
/** Asking to move later than this before either visit is refused online (call the salon). */
export const MOVE_MIN_NOTICE_MS = 30 * 60 * 1000

export interface PriorVisit {
  id: string
  starts_at: string
  status: string
  service_id: string | null
  move_state: string | null
}

export type WeekRule =
  | { kind: 'ok' }
  | { kind: 'move'; visit: PriorVisit }
  | { kind: 'move_pending'; visit: PriorVisit }
  | { kind: 'same_service'; visit: PriorVisit }

const ACTIVE = new Set(['pending', 'confirmed'])
const DONE = new Set(['completed', 'paid'])

export function weekRule(visits: PriorVisit[], newStart: Date, newServiceId: string | null, now: Date): WeekRule {
  const t = newStart.getTime()
  const near = visits
    .filter((v) => Math.abs(new Date(v.starts_at).getTime() - t) < WEEK_MS)
    .sort((a, b) => Math.abs(new Date(a.starts_at).getTime() - t) - Math.abs(new Date(b.starts_at).getTime() - t))

  const pending = visits.find((v) => v.move_state === 'requested' && v.status === 'pending')
  if (pending) return { kind: 'move_pending', visit: pending }

  const coming = near.find((v) => ACTIVE.has(v.status) && new Date(v.starts_at).getTime() > now.getTime())
  if (coming) return { kind: 'move', visit: coming }

  const sameDone = near.find((v) =>
    (DONE.has(v.status) || (ACTIVE.has(v.status) && new Date(v.starts_at).getTime() <= now.getTime())) &&
    !!newServiceId && v.service_id === newServiceId)
  if (sameDone) return { kind: 'same_service', visit: sameDone }

  return { kind: 'ok' }
}

/** When the shop's automatic choice applies: after the shop's delay, but never after the earlier of the two visits. */
export function moveDueAt(now: Date, autoMinutes: number, oldStart: Date, newStart: Date): Date {
  return new Date(Math.min(now.getTime() + autoMinutes * 60_000, oldStart.getTime(), newStart.getTime()))
}

/** Too late to ask online: one of the two visits starts within MOVE_MIN_NOTICE_MS. */
export function moveTooLate(now: Date, oldStart: Date, newStart: Date): boolean {
  return Math.min(oldStart.getTime(), newStart.getTime()) - now.getTime() < MOVE_MIN_NOTICE_MS
}
