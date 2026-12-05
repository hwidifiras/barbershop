// Fake-booking flood guard for the public booking page (docs/barbershop-mode/SPEC.md 4.28). Pure rules only;
// /api/book counts from the database (shared by every server instance, unlike the in-memory IP limit).
// Tests: tests/unit/barbershop-flood.spec.ts

/** New clients a shop may receive per hour / per 24 h (any source: barbers' walk-ins count too). */
export const NEW_CLIENTS_PER_HOUR = 15
export const NEW_CLIENTS_PER_DAY = 60
/** Online bookings (move requests included) one phone number may make per 24 h. */
export const ONLINE_BOOKINGS_PER_PHONE_DAY = 2

export type FloodReason = 'shop_hour' | 'shop_day' | 'phone_day'
export type FloodVerdict = { ok: true } | { ok: false; reason: FloodReason }

export interface FloodCounts {
  /** True when the phone number is not yet a client of the shop. */
  isNewClient: boolean
  newClientsLastHour: number
  newClientsLastDay: number
  /** Online bookings this phone's client made in the last 24 h (0 for a new client). */
  phoneBookingsLastDay: number
}

/**
 * A known client is limited per number (the one-visit-a-week rule already stops most repeats);
 * a new number is limited per shop, so a script inventing numbers cannot fill the agenda.
 */
export function floodCheck(c: FloodCounts): FloodVerdict {
  if (!c.isNewClient) {
    return c.phoneBookingsLastDay >= ONLINE_BOOKINGS_PER_PHONE_DAY ? { ok: false, reason: 'phone_day' } : { ok: true }
  }
  if (c.newClientsLastHour >= NEW_CLIENTS_PER_HOUR) return { ok: false, reason: 'shop_hour' }
  if (c.newClientsLastDay >= NEW_CLIENTS_PER_DAY) return { ok: false, reason: 'shop_day' }
  return { ok: true }
}

/** One owner alert per shop per hour: the notification_log ref_id for that hour (UTC). */
export function floodAlertRef(businessId: string, now: Date): string {
  return `flood:${businessId}:${now.toISOString().slice(0, 13)}`
}
