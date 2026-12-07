// "Ce client a terminé ?" pop-up on the barber's screen (/moi) and the owner's Aujourd'hui (SPEC 4.33):
// a visit whose planned end passed a few minutes ago and that is still open asks to be closed (Terminé /
// Encaisser), so the queue, the delay estimate and the takings stay right. Pure rules; tests in
// tests/unit/barbershop-close-reminder.spec.ts.

const MIN = 60_000
/** Minutes after the planned end before the pop-up appears (the cut may run a little long). */
export const CLOSE_POPUP_AFTER_MIN = 5
/** "Plus tard" hides that visit for this long, then the pop-up comes back. */
export const CLOSE_SNOOZE_MIN = 10
/** Older open visits are left to the "À clôturer" list: no pop-up for a visit of this morning at closing time. */
export const CLOSE_POPUP_MAX_AGE_MIN = 12 * 60

export interface ClosableVisit { id: string; status: string; starts_at: string; ends_at: string }

/** The visit to ask about now (earliest first) and how many others are also waiting to be closed. */
export function closeReminder<T extends ClosableVisit>(visits: T[], nowMs: number, snoozedUntil: Record<string, number>): { visit: T; others: number } | null {
  const due = visits
    .filter((v) => v.status === 'pending' || v.status === 'confirmed')
    .filter((v) => {
      const end = Date.parse(v.ends_at)
      return end + CLOSE_POPUP_AFTER_MIN * MIN <= nowMs && end >= nowMs - CLOSE_POPUP_MAX_AGE_MIN * MIN
    })
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const visit = due.find((v) => !(snoozedUntil[v.id] > nowMs))
  return visit ? { visit, others: due.length - 1 } : null
}

/** Snoozes still running (old ones dropped, so the saved list stays small). */
export function snooze(snoozedUntil: Record<string, number>, id: string, nowMs: number): Record<string, number> {
  const kept = Object.fromEntries(Object.entries(snoozedUntil).filter(([, until]) => until > nowMs))
  return { ...kept, [id]: nowMs + CLOSE_SNOOZE_MIN * MIN }
}
