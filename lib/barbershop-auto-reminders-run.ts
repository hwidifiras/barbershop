// Sends the automatic WhatsApp reminders (SPEC 4.32). Server only, called every 5 minutes by
// /api/cron/barber-nudge. Does nothing unless a shop turned auto_reminders on AND has its WhatsApp Business
// credentials and template (autoRemindersReady). At most one message per visit and time: the mark is written
// in notification_log (unique ref_id/type/channel) BEFORE sending, so two runs can never both send.

import type { SupabaseClient } from '@supabase/supabase-js'
import { isBarbershopMode } from '@/lib/vertical'
import { addDaysYmd, dayRangeIso, localYmd } from '@/lib/barbershop-today'
import { minutesInTimezone } from '@/lib/barbershop-slots'
import { REMINDER_TYPE, reminderRef } from '@/lib/barbershop-reminders'
import { sendWhatsAppBody } from '@/lib/whatsapp'
import {
  AUTO_REMINDER_CHANNEL, AUTO_REMINDER_FAILED_TYPE, AUTO_REMINDER_TYPE, autoRemindersReady, dueAutoReminders,
  inSendWindow, reminderTemplateBody, type AutoReminderAppt,
} from '@/lib/barbershop-auto-reminders'

export async function sendAutoReminders(db: SupabaseClient, now: Date = new Date()): Promise<{ sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  const { data: shops, error } = await db.from('businesses')
    .select('id, name, type, barbershop_mode, timezone, auto_reminders, wa_enabled, meta_whatsapp_phone_number_id, meta_whatsapp_access_token, wa_template_reminder, wa_template_language')
    .eq('auto_reminders', true)
  if (error) { console.error('[auto-reminders] load shops:', error.message); return { sent, failed } }

  // SPEC 4.36: a shop on the newer WhatsApp messages gets its reminders from there (never two reminders).
  for (const shop of (shops ?? []).filter((b) => isBarbershopMode(b) && autoRemindersReady(b) && !b.wa_enabled)) {
    const tz = shop.timezone || 'Africa/Tunis'
    if (!inSendWindow(minutesInTimezone(now.toISOString(), tz))) continue
    const tomorrow = addDaysYmd(localYmd(now, tz), 1)
    const range = dayRangeIso(tomorrow, tz)
    const { data: rows, error: apErr } = await db.from('appointments')
      .select('id, starts_at, status, move_state, clients(name, phone)')
      .eq('business_id', shop.id).in('status', ['pending', 'confirmed'])
      .gte('starts_at', range.from).lt('starts_at', range.to)
    if (apErr) { console.error('[auto-reminders] load appointments:', shop.id, apErr.message); continue }
    const appts = (rows ?? []) as unknown as AutoReminderAppt[]
    if (appts.length === 0) continue

    const refs = appts.map((a) => reminderRef(a.id, a.starts_at))
    const { data: marks } = await db.from('notification_log').select('ref_id')
      .eq('business_id', shop.id).in('type', [REMINDER_TYPE, AUTO_REMINDER_TYPE, AUTO_REMINDER_FAILED_TYPE]).in('ref_id', refs)
    const due = dueAutoReminders(appts, new Set((marks ?? []).map((m) => m.ref_id as string)), (a) => reminderRef(a.id, a.starts_at))

    const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
      .format(new Date(`${tomorrow}T12:00:00Z`))
    for (const a of due) {
      const body = reminderTemplateBody({
        phone: a.clients?.phone, template: shop.wa_template_reminder!, language: shop.wa_template_language,
        name: a.clients?.name ?? '', day, shop: shop.name ?? '',
        time: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(a.starts_at)),
      })
      if (!body) continue
      const ref = reminderRef(a.id, a.starts_at)
      // Claim first: a duplicate (23505) means another run or the barber already took it.
      const { error: claimErr } = await db.from('notification_log')
        .insert({ business_id: shop.id, ref_id: ref, type: AUTO_REMINDER_TYPE, channel: AUTO_REMINDER_CHANNEL })
      if (claimErr) { if (claimErr.code !== '23505') console.error('[auto-reminders] claim:', claimErr.message); continue }
      const res = await sendWhatsAppBody(body, { phoneNumberId: shop.meta_whatsapp_phone_number_id!, accessToken: shop.meta_whatsapp_access_token! })
      if (res.ok) { sent++; continue }
      failed++
      console.error('[auto-reminders] send failed:', JSON.stringify({ businessId: shop.id, appointmentId: a.id, error: res.error }))
      // Leave it to the barber: the visit shows as "not reminded" again, and the job will not retry it.
      await db.from('notification_log').delete().eq('business_id', shop.id).eq('ref_id', ref).eq('type', AUTO_REMINDER_TYPE)
      await db.from('notification_log').insert({ business_id: shop.id, ref_id: ref, type: AUTO_REMINDER_FAILED_TYPE, channel: AUTO_REMINDER_CHANNEL })
    }
  }
  return { sent, failed }
}
