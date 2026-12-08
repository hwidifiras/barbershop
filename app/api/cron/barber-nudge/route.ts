// "Ce client a terminé ?" phone reminders (docs/barbershop-mode/SPEC.md 4.18). Called every 5 minutes by
// pg_cron + pg_net in Supabase (migration 047) with `Authorization: Bearer <NUDGE_CRON_SECRET>`.
// Only shops in barbershop mode with at least one phone that turned notifications on. Rules in
// lib/barbershop-nudge.ts; one reminder per client ever (notification_log, unique ref_id/type/channel).

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isBarbershopMode } from '@/lib/vertical'
import { pushConfigured } from '@/lib/push'
import { notifyShop } from '@/lib/shop-events'
import { settleDueMoves } from '@/lib/barbershop-move'
import { sendAutoReminders } from '@/lib/barbershop-auto-reminders-run'
import { qualityCheckDue, runWhatsApp } from '@/lib/barbershop-wa-run'
import { NUDGE_GAP_MIN, NUDGE_MAX_AGE_MIN, NEXT_CLIENT_WITHIN_MIN, nudgePayload, pickNudge, type NudgeAppt } from '@/lib/barbershop-nudge'

export const dynamic = 'force-dynamic'

const TYPE = 'overdue_nudge'
const MIN = 60_000

async function run(req: NextRequest) {
  const auth = req.headers.get('authorization') ?? ''
  const secret = auth.startsWith('Bearer ') ? auth.slice(7) : null
  if (!process.env.NUDGE_CRON_SECRET || secret !== process.env.NUDGE_CRON_SECRET) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  // SPEC 4.26: move requests without an answer get the shop's automatic choice (runs even without push).
  const moves = await settleDueMoves(async (businessId, employeeId, t) => {
    // Written to the list even without phone notifications set up (SPEC 4.35).
    await notifyShop(businessId, { title: t.title, body: t.body, tag: t.tag, url: '/booking' }, { kind: 'move_auto', appointmentId: t.appointmentId, employeeIds: [employeeId] })
  }).catch((e) => { console.error('[nudge] settle moves:', e instanceof Error ? e.message : e); return 0 })
  if (moves) console.log('[nudge] moves settled:', moves)

  // SPEC 4.32: automatic WhatsApp reminders the evening before (only shops that turned them on and have WhatsApp Business).
  const reminders = await sendAutoReminders(createServiceClient())
    .catch((e) => { console.error('[nudge] auto reminders:', e instanceof Error ? e.message : e); return { sent: 0, failed: 0 } })
  if (reminders.sent || reminders.failed) console.log('[nudge] auto reminders:', JSON.stringify(reminders))

  // SPEC 4.36: WhatsApp messages to clients (only shops that turned them on and connected their own number).
  const wa = await runWhatsApp(createServiceClient(), { checkQuality: qualityCheckDue() })
    .catch((e) => { console.error('[nudge] whatsapp:', e instanceof Error ? e.message : e); return { sent: 0, failed: 0, skipped: 0 } })
  if (wa.sent || wa.failed) console.log('[nudge] whatsapp:', JSON.stringify(wa))

  if (!pushConfigured()) return NextResponse.json({ sent: 0, moves, reason: 'push_not_configured' })

  const db = createServiceClient()
  const now = Date.now()

  const { data: subs, error: subErr } = await db.from('push_subscriptions').select('business_id')
  if (subErr) {
    console.error('[nudge] load subscriptions:', subErr.message)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  }
  const businessIds = [...new Set((subs ?? []).map((s) => s.business_id as string))]
  if (businessIds.length === 0) return NextResponse.json({ shops: 0, sent: 0 })

  const { data: shops } = await db.from('businesses').select('id, type, barbershop_mode, timezone').in('id', businessIds)
  let sent = 0
  for (const shop of (shops ?? []).filter((b) => isBarbershopMode(b))) {
    const { data: rows, error } = await db.from('appointments')
      .select('id, starts_at, ends_at, status, employee_id, client_id, service_id, clients(name)')
      .eq('business_id', shop.id)
      .gte('ends_at', new Date(now - NUDGE_MAX_AGE_MIN * MIN).toISOString())
      .lte('starts_at', new Date(now + NEXT_CLIENT_WITHIN_MIN * MIN).toISOString())
      .in('status', ['pending', 'confirmed'])
    if (error) { console.error('[nudge] load appointments:', shop.id, error.message); continue }
    const appts: NudgeAppt[] = (rows ?? []).map((r) => {
      const c = r.clients as { name: string | null } | { name: string | null }[] | null
      return {
        id: r.id, starts_at: r.starts_at, ends_at: r.ends_at, status: r.status,
        employee_id: r.employee_id, client_id: r.client_id, service_id: r.service_id,
        client_name: (Array.isArray(c) ? c[0]?.name : c?.name) ?? null,
      }
    })
    if (appts.length < 2) continue

    const { data: log } = await db.from('notification_log').select('ref_id, sent_at')
      .eq('business_id', shop.id).eq('type', TYPE).eq('channel', 'push')
      .gte('sent_at', new Date(now - 24 * 60 * MIN).toISOString())
    const already = new Set((log ?? []).map((l) => l.ref_id as string))
    const last = (log ?? []).reduce<number | null>((m, l) => Math.max(m ?? 0, Date.parse(l.sent_at as string)), null)

    const pick = pickNudge(appts, now, already, last !== null && now - last < NUDGE_GAP_MIN * MIN ? last : null)
    if (!pick) continue
    // Claim first: the unique index makes a double run (two cron calls at once) send only one.
    const { error: claimErr } = await db.from('notification_log').insert({ business_id: shop.id, ref_id: pick.appt.id, type: TYPE, channel: 'push' })
    if (claimErr) continue
    const res = await notifyShop(shop.id, nudgePayload(pick.appt, pick.next, shop.timezone ?? 'UTC', now), { kind: 'close_nudge', appointmentId: pick.appt.id, employeeIds: [pick.appt.employee_id] })
    sent += res.sent
  }
  return NextResponse.json({ shops: businessIds.length, sent })
}

export const GET = run
export const POST = run
