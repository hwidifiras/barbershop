// "Ce client a terminé ?" phone reminder (docs/barbershop-mode/SPEC.md 4.18). Pure, unit-tested in
// tests/unit/barbershop-nudge.spec.ts; sent by /api/cron/barber-nudge every 5 minutes.
// Middle ground agreed with the owner: a barber who taps as he goes gets none; on a bad day, 2-3.

import type { PushPayload } from '@/lib/barbershop-push'

export interface NudgeAppt {
  id: string
  starts_at: string
  ends_at: string
  status: string
  employee_id: string | null
  client_id: string | null
  service_id: string | null
  client_name: string | null
}

const MIN = 60_000
/** An open visit this long past its planned end is probably finished and forgotten. */
export const NUDGE_AFTER_MIN = 20
/** Older than this, it is a leftover (morning, yesterday): Today's gold card handles it, no push. */
export const NUDGE_MAX_AGE_MIN = 180
/** Only worth a push when the barber's next client is due within this window (or already waiting). */
export const NEXT_CLIENT_WITHIN_MIN = 60
/** At most one push per shop in this window. */
export const NUDGE_GAP_MIN = 30

const OPEN = new Set(['pending', 'confirmed'])

/**
 * The one visit to remind about now, or null. `alreadyNudged`: visits that already had their reminder
 * (one per client, ever). `lastNudgeMs`: when the shop last got one (30-min gap).
 */
export function pickNudge(appts: NudgeAppt[], nowMs: number, alreadyNudged: Set<string>, lastNudgeMs: number | null): { appt: NudgeAppt; next: NudgeAppt } | null {
  if (lastNudgeMs !== null && nowMs - lastNudgeMs < NUDGE_GAP_MIN * MIN) return null
  const open = appts.filter((a) => OPEN.has(a.status)).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
  for (const a of open) {
    if (alreadyNudged.has(a.id)) continue
    const end = Date.parse(a.ends_at)
    if (end > nowMs - NUDGE_AFTER_MIN * MIN || end < nowMs - NUDGE_MAX_AGE_MIN * MIN) continue
    // Someone is affected: the same barber's next open client, due soon or already waiting (not itself over).
    const next = open.find((b) => b.id !== a.id
      && (a.employee_id === null || b.employee_id === a.employee_id)
      && Date.parse(b.starts_at) >= Date.parse(a.starts_at)
      && Date.parse(b.starts_at) <= nowMs + NEXT_CLIENT_WITHIN_MIN * MIN
      && Date.parse(b.ends_at) > nowMs)
    if (next) return { appt: a, next }
  }
  return null
}

function hhmm(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
}

/** "Ce client a terminé ?" — Ahmed (14:00) n'est pas encore encaissé. Prochain client à 15:00. Tap = payment screen. */
export function nudgePayload(appt: NudgeAppt, next: NudgeAppt, timezone: string, nowMs: number): PushPayload {
  const who = appt.client_name?.trim() || 'Le client'
  const nextLine = Date.parse(next.starts_at) <= nowMs
    ? 'Le client suivant attend.'
    : `Prochain client à ${hhmm(next.starts_at, timezone)}.`
  const p = new URLSearchParams({ bookingId: appt.id, from: 'today' })
  if (appt.client_id) p.set('clientId', appt.client_id)
  if (appt.service_id) p.set('serviceId', appt.service_id)
  if (appt.employee_id) p.set('staffId', appt.employee_id)
  return {
    title: 'Ce client a terminé ?',
    body: `${who} (${hhmm(appt.starts_at, timezone)}) n'est pas encore encaissé. ${nextLine}`,
    url: `/pos?${p.toString()}`,
    tag: `nudge-${appt.id}`,
  }
}
