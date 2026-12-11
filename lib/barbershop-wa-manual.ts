// Manual WhatsApp messages (docs/barbershop-mode/SPEC.md 4.43): ready texts for confirmation, reminder and delay,
// opened in WhatsApp in one tap; the barber presses Envoyer. Nothing is sent automatically. Off by default
// (businesses.wa_manual, migration 071). Pure helpers; tests/unit/barbershop-wa-manual.spec.ts.

import type { SupabaseClient } from '@supabase/supabase-js'
import { fr, fmt } from '@/lib/barbershop-fr'
import { addDaysYmd, localYmd } from '@/lib/barbershop-today'
import { reminderUrl } from '@/lib/barbershop-reminders'

export type WaKind = 'confirm' | 'reminder' | 'late' | 'free'
export const WA_KINDS: WaKind[] = ['confirm', 'reminder', 'late', 'free']
/** notification_log type for a confirmation opened in WhatsApp (ref = appointment id: once per visit). */
export const CONFIRM_TYPE = 'confirm_manual'
/** Online bookings received in the last N days are listed "à confirmer". */
export const CONFIRM_WINDOW_DAYS = 3

const W = fr.waManual

/** "aujourd'hui", "demain" or "samedi 13 décembre", in the shop's time zone. */
export function whenWord(startsAt: string, nowMs: number, timezone: string): string {
  const day = localYmd(new Date(startsAt), timezone)
  const today = localYmd(new Date(nowMs), timezone)
  if (day === today) return W.today
  if (day === addDaysYmd(today, 1)) return W.tomorrow
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${day}T12:00:00Z`))
}

export function timeWord(startsAt: string, timezone: string): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: timezone })
    .format(new Date(startsAt)).replace(':', 'h')
}

export function waText(kind: WaKind, o: { name: string; shop: string; startsAt?: string | null; nowMs: number; timezone: string }): string {
  const name = (o.name ?? '').trim().split(/\s+/)[0] ?? ''
  if (kind === 'free' || !o.startsAt) return fmt(W.msgFree, { name }).replace(/^Bonjour ,/, 'Bonjour,')
  const vars = { name, shop: o.shop, when: whenWord(o.startsAt, o.nowMs, o.timezone), time: timeWord(o.startsAt, o.timezone) }
  const t = kind === 'confirm' ? W.msgConfirm : kind === 'reminder' ? W.msgReminder : W.msgLate
  return fmt(t, vars).replace(/^Bonjour ,/, 'Bonjour,')
}

/** wa.me link with the text ready, or null when the phone can't be used. */
export function waLink(phone: string | null | undefined, kind: WaKind, o: Parameters<typeof waText>[1]): string | null {
  return reminderUrl(phone, waText(kind, o))
}

/** Which ready texts fit a visit: confirmation and reminder only before it starts; delay only on its day. */
export function kindsFor(startsAt: string | null | undefined, nowMs: number, timezone: string): WaKind[] {
  if (!startsAt) return ['free']
  const start = Date.parse(startsAt)
  const sameDay = localYmd(new Date(start), timezone) === localYmd(new Date(nowMs), timezone)
  if (start <= nowMs) return sameDay ? ['late', 'free'] : ['free']
  return sameDay ? ['confirm', 'reminder', 'late', 'free'] : ['confirm', 'reminder', 'free']
}

export interface ConfirmAppt {
  id: string
  starts_at: string
  status: string
  source: string | null
  created_at: string
  employee_id: string | null
}

/** Online bookings still to come, received in the last CONFIRM_WINDOW_DAYS days, earliest first. */
export function toConfirm<T extends ConfirmAppt>(appts: T[], nowMs: number): T[] {
  const since = nowMs - CONFIRM_WINDOW_DAYS * 86_400_000
  return appts
    .filter((a) => a.source === 'online' && (a.status === 'pending' || a.status === 'confirmed')
      && Date.parse(a.starts_at) > nowMs && Date.parse(a.created_at) >= since)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
}

/** Is the shop's "Messages WhatsApp à la main" on? Never throws: an error (column not there yet) means off. */
export async function waManualOn(db: SupabaseClient, businessId: string): Promise<boolean> {
  try {
    const { data, error } = await db.from('businesses').select('wa_manual').eq('id', businessId).maybeSingle()
    if (error || !data) return false
    return (data as { wa_manual?: boolean | null }).wa_manual === true
  } catch {
    return false
  }
}
