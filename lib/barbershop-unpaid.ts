// "Non encaissés" (docs/barbershop-mode/SPEC.md 4.38): visits whose money was never taken stay in sight until the
// owner handles them, instead of vanishing after a week.
//   - "Terminé, pas encaissé" (status completed): the last `unpaid_days` days (shop setting, default 2, today
//     counts as day 1) stay in Aujourd'hui's orange "À encaisser" box; older ones move to the Non encaissés page.
//   - "Pas clôturés" (still pending / confirmed after a day that is over): nobody marked anything. Today's are on
//     Aujourd'hui's own list; earlier days go to the page. Held move requests are left to the move system.
// The rules are pure and unit-tested (tests/unit/barbershop-unpaid.spec.ts); the queries share them.

import type { SupabaseClient } from '@supabase/supabase-js'
import { addDaysYmd, dayRangeIso, localYmd } from '@/lib/barbershop-today'

export const UNPAID_DAYS_DEFAULT = 2
/** What Réglages → Salon offers. */
export const UNPAID_DAYS_CHOICES = [1, 2, 3, 7] as const
const UNPAID_DAYS_MAX = 30

/** A stored or typed value as a number of days (1..30); anything else is the default. */
export function cleanUnpaidDays(v: unknown): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= UNPAID_DAYS_MAX ? n : UNPAID_DAYS_DEFAULT
}

/**
 * The two time limits, in the shop's time zone.
 *   boxFrom : start of the oldest day still shown in "À encaisser" (today minus days-1). Older Terminé → the page.
 *   todayFrom : start of today. Visits still open whose day is over (before today) → "Pas clôturés".
 */
export function unpaidLimits(nowMs: number, days: number, timezone: string): { boxFrom: string; todayFrom: string } {
  const ymd = localYmd(new Date(nowMs), timezone)
  const d = cleanUnpaidDays(days)
  return { boxFrom: dayRangeIso(addDaysYmd(ymd, -(d - 1)), timezone).from, todayFrom: dayRangeIso(ymd, timezone).from }
}

export interface UnpaidRow { id: string; starts_at: string; price: number | string | null; status: string }

/** "4 visites · 80 TND": how many and how much is waiting (a missing price counts 0). */
export function unpaidTotal(rows: { price: number | string | null }[]): { count: number; amount: number } {
  const amount = rows.reduce((t, r) => { const n = Number(r.price); return t + (Number.isFinite(n) ? n : 0) }, 0)
  return { count: rows.length, amount: Math.round(amount * 1000) / 1000 }
}

/** Rows grouped by the shop's local day, newest day first; inside a day, by time. */
export function groupByDay<T extends { starts_at: string }>(rows: T[], timezone: string): { ymd: string; rows: T[] }[] {
  const map = new Map<string, T[]>()
  for (const r of [...rows].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const k = localYmd(new Date(r.starts_at), timezone)
    const list = map.get(k)
    if (list) list.push(r)
    else map.set(k, [r])
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([ymd, list]) => ({ ymd, rows: list }))
}

/**
 * The shop's setting, read on its own and never throwing: before migration 067 (or on any error) it is the
 * default, so Aujourd'hui and the page keep working.
 */
export async function unpaidDaysOf(db: SupabaseClient, businessId: string): Promise<number> {
  try {
    const { data, error } = await db.from('businesses').select('unpaid_days').eq('id', businessId).maybeSingle()
    if (error || !data) return UNPAID_DAYS_DEFAULT
    return cleanUnpaidDays((data as { unpaid_days?: unknown }).unpaid_days)
  } catch {
    return UNPAID_DAYS_DEFAULT
  }
}

/** Held move requests (status pending, move_state requested) are settled by the move system, never listed here. */
export const NOT_HELD_MOVE = 'move_state.is.null,move_state.neq.requested'

/**
 * How many visits wait on the Non encaissés page (Terminé older than the box + Pas clôturés before today).
 * Used for the "Plus" menu and the link under "À encaisser". Owner's session (RLS) and own shop only.
 * Never throws: 0 on error.
 */
export async function unpaidPageCount(db: SupabaseClient, business: { id: string; timezone: string | null }, nowMs = Date.now()): Promise<number> {
  try {
    const tz = business.timezone ?? 'UTC'
    const { boxFrom, todayFrom } = unpaidLimits(nowMs, await unpaidDaysOf(db, business.id), tz)
    const [done, open] = await Promise.all([
      db.from('appointments').select('id', { head: true, count: 'exact' })
        .eq('business_id', business.id).eq('status', 'completed').lt('starts_at', boxFrom),
      db.from('appointments').select('id', { head: true, count: 'exact' })
        .eq('business_id', business.id).in('status', ['pending', 'confirmed']).lt('ends_at', todayFrom).or(NOT_HELD_MOVE),
    ])
    return (done.count ?? 0) + (open.count ?? 0)
  } catch {
    return 0
  }
}
