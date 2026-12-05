// Which days the public booking page offers, shared by the page and /api/book (pilot audit fix 3, SPEC 4.29).
// Tests: tests/unit/barbershop-booking-window.spec.ts

/** Days offered on the booking page, starting today (or the opening date, SPEC 4.25). */
export const DAYS_AHEAD = 14
/** A time that has just passed is still accepted (the client was slow to confirm). */
export const PAST_GRACE_MS = 5 * 60 * 1000

function addDays(ymd: string, n: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** First and last day (YYYY-MM-DD, shop time zone) the page offers. */
export function bookingWindow(today: string, opensOn: string | null | undefined): { first: string; last: string } {
  const first = opensOn && opensOn > today ? opensOn : today
  return { first, last: addDays(first, DAYS_AHEAD - 1) }
}

export type WindowCheck = { ok: true } | { ok: false; reason: 'past' | 'too_far' }

/**
 * Server check for an online booking. One extra day is tolerated at the far end: a page opened before
 * midnight still offers yesterday's last day.
 */
export function checkBookingWindow(a: { date: string; startsAt: Date; today: string; opensOn?: string | null; now: Date }): WindowCheck {
  if (a.startsAt.getTime() < a.now.getTime() - PAST_GRACE_MS) return { ok: false, reason: 'past' }
  const { last } = bookingWindow(a.today, a.opensOn)
  if (a.date > addDays(last, 1)) return { ok: false, reason: 'too_far' }
  return { ok: true }
}
