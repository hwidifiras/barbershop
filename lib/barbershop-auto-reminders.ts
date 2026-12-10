// Automatic WhatsApp reminders the evening before (SPEC 4.32). Pure rules only; the sending runs in
// lib/barbershop-auto-reminders-run.ts, called by the 5-minute job (/api/cron/barber-nudge).
// Off by default: a shop needs auto_reminders on AND its own WhatsApp Business (Meta) number, token and an
// approved "utility" template. Business-started WhatsApp messages must use an approved template; plain text
// is refused outside a 24-hour chat window. Tests: tests/unit/barbershop-auto-reminders.spec.ts.

import { whatsappNumber } from '@/lib/phone'

export const AUTO_REMINDER_TYPE = 'reminder_auto'
/** A send that failed: logged so the job does not retry every 5 minutes; the barber can still send by hand. */
export const AUTO_REMINDER_FAILED_TYPE = 'reminder_auto_failed'
export const AUTO_REMINDER_CHANNEL = 'whatsapp'
/** Window in the shop's time zone, the day before: from 18:00, never after 21:00 (no messages at night). */
export const SEND_FROM_MIN = 18 * 60
export const SEND_UNTIL_MIN = 21 * 60

export interface AutoReminderShop {
  auto_reminders: boolean | null
  meta_whatsapp_phone_number_id: string | null
  meta_whatsapp_access_token: string | null
  wa_template_reminder: string | null
  wa_template_language?: string | null
}

/** On, and everything WhatsApp needs is filled in. */
export function autoRemindersReady(shop: AutoReminderShop): boolean {
  return !!(shop.auto_reminders && shop.meta_whatsapp_phone_number_id?.trim()
    && shop.meta_whatsapp_access_token?.trim() && shop.wa_template_reminder?.trim())
}

export function inSendWindow(localMinutes: number): boolean {
  return localMinutes >= SEND_FROM_MIN && localMinutes < SEND_UNTIL_MIN
}

export interface AutoReminderAppt {
  id: string
  starts_at: string
  status: string
  move_state?: string | null
  clients: { name: string | null; phone: string | null } | null
}

/**
 * Tomorrow's visits that should get a reminder now: still to come (pending/confirmed), not a move request
 * waiting for an answer, a usable phone, and no reminder yet for this time (sent by hand, sent
 * automatically, or failed). `markedRefs` holds notification_log ref_ids (reminderRef: id@time).
 */
export function dueAutoReminders<T extends AutoReminderAppt>(appts: T[], markedRefs: Set<string>, refOf: (a: T) => string): T[] {
  return appts.filter((a) => (a.status === 'pending' || a.status === 'confirmed')
    && a.move_state !== 'requested'
    && !!whatsappNumber(a.clients?.phone)
    && !markedRefs.has(refOf(a)))
}

/**
 * Meta WhatsApp Cloud API body for the reminder template. The template must have 4 body variables in this
 * order: {{1}} client name, {{2}} day ("lundi 7 décembre"), {{3}} time ("15:30"), {{4}} shop name.
 */
export function reminderTemplateBody(opts: {
  phone: string | null | undefined; template: string; language?: string | null
  name: string; day: string; time: string; shop: string
}): Record<string, unknown> | null {
  const to = whatsappNumber(opts.phone)
  if (!to || !opts.template.trim()) return null
  const text = (t: string) => ({ type: 'text', text: t.trim() || '-' })
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: opts.template.trim(),
      language: { code: opts.language?.trim() || 'fr' },
      components: [{ type: 'body', parameters: [text(opts.name), text(opts.day), text(opts.time), text(opts.shop)] }],
    },
  }
}
