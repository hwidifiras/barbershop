// Sends the WhatsApp messages to clients (docs/barbershop-mode/SPEC.md 4.36). Server only.
// Called every 5 minutes by /api/cron/barber-nudge (all shops), right after an online booking or a move answer
// (that shop, those kinds only), and by the owner's "Vérifier maintenant" button in Réglages → WhatsApp.
// Does nothing for a shop unless wa_enabled is on AND its own number + token are filled in.
//
// Never twice: each message first claims a row in wa_messages (unique per shop + dedupe_key), then sends.
// Two runs at once (cron + a booking) can never both send. Rules live in lib/barbershop-wa.ts (unit-tested).

import type { SupabaseClient } from '@supabase/supabase-js'
import { isBarbershopMode } from '@/lib/vertical'
import { localYmd } from '@/lib/barbershop-today'
import { minutesInTimezone } from '@/lib/barbershop-slots'
import { estimateDelays, type DelayAppt } from '@/lib/barbershop-delay'
import { REMINDER_TYPE, reminderRef } from '@/lib/barbershop-reminders'
import { AUTO_REMINDER_TYPE } from '@/lib/barbershop-auto-reminders'
import { SITE_URL } from '@/lib/brand'
import {
  WA_TEMPLATES, allowedByPause, budgetAllows, categoryOf, clientBlock, clientChangeForError, comebackDue, dedupeKey,
  escalatePause, inSendHours, kindSwitchOn, parseWaSettings, pauseForQuality, priceOf, reminderDue, templateBody,
  usageOf, type WaClient, type WaKind, type WaPause, type WaSettings,
} from '@/lib/barbershop-wa'

const GRAPH = 'https://graph.facebook.com/v21.0'
const MIN = 60_000
const H = 60 * MIN

export interface WaShop {
  id: string
  name: string | null
  slug: string | null
  timezone: string | null
  type?: string | null
  barbershop_mode?: boolean | null
  wa_enabled: boolean | null
  wa_settings: unknown
  wa_pause: string | null
  wa_quality?: string | null
  meta_whatsapp_phone_number_id: string | null
  meta_whatsapp_access_token: string | null
}

const SHOP_COLS = 'id, name, slug, timezone, type, barbershop_mode, wa_enabled, wa_settings, wa_pause, wa_quality, meta_whatsapp_phone_number_id, meta_whatsapp_access_token'
const CLIENT_COLS = 'id, name, phone, wa_optin, wa_marketing, wa_status, wa_stopped_at'

type ClientRow = WaClient & { id: string; name: string | null }

export function waConnected(shop: Pick<WaShop, 'meta_whatsapp_phone_number_id' | 'meta_whatsapp_access_token'>): boolean {
  return !!(shop.meta_whatsapp_phone_number_id?.trim() && shop.meta_whatsapp_access_token?.trim())
}

/** Link to the shop's booking page. On a test (preview) deployment, the preview itself, never the live site. */
export function bookingUrl(slug: string | null): string {
  const preview = process.env.VERCEL_ENV === 'preview' && (process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL)
  const base = preview ? `https://${preview}` : SITE_URL
  return slug ? `${base}/book/${slug}` : base
}

// ─── Meta Cloud API ──────────────────────────────────────────────────────────

export type SendResult = { ok: true; wamid: string | null } | { ok: false; code: number | null; error: string }

/** Posts one message. Never logs or returns the token. */
export async function graphSend(body: Record<string, unknown>, cred: { phoneNumberId: string; accessToken: string }): Promise<SendResult> {
  try {
    const res = await fetch(`${GRAPH}/${encodeURIComponent(cred.phoneNumberId)}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cred.accessToken}` },
      body: JSON.stringify(body),
    })
    const json = await res.json().catch(() => null) as { messages?: { id?: string }[]; error?: { code?: number; message?: string; error_data?: { details?: string } } } | null
    if (res.ok) return { ok: true, wamid: json?.messages?.[0]?.id ?? null }
    const e = json?.error
    return { ok: false, code: typeof e?.code === 'number' ? e.code : null, error: String(e?.error_data?.details ?? e?.message ?? `http_${res.status}`).slice(0, 300) }
  } catch (err) {
    return { ok: false, code: null, error: err instanceof Error ? err.message.slice(0, 200) : 'network' }
  }
}

/** The number's name and quality as Meta sees them (for the settings card and the spam protection). */
export async function graphPhoneInfo(cred: { phoneNumberId: string; accessToken: string }): Promise<{ ok: true; name: string | null; number: string | null; quality: string | null; tier: string | null } | { ok: false; error: string }> {
  try {
    const res = await fetch(`${GRAPH}/${encodeURIComponent(cred.phoneNumberId)}?fields=verified_name,display_phone_number,quality_rating,messaging_limit_tier`, {
      headers: { Authorization: `Bearer ${cred.accessToken}` },
    })
    const json = await res.json().catch(() => null) as { verified_name?: string; display_phone_number?: string; quality_rating?: string; messaging_limit_tier?: string; error?: { message?: string } } | null
    if (!res.ok) return { ok: false, error: String(json?.error?.message ?? `http_${res.status}`).slice(0, 300) }
    return { ok: true, name: json?.verified_name ?? null, number: json?.display_phone_number ?? null, quality: json?.quality_rating ?? null, tier: json?.messaging_limit_tier ?? null }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message.slice(0, 200) : 'network' }
  }
}

// ─── Formatting (shop time zone, French) ─────────────────────────────────────

function fmtDay(iso: string, tz: string): string {
  return new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(new Date(iso))
}
function fmtTime(iso: string | number, tz: string): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(new Date(iso))
}
const firstName = (n: string | null | undefined) => (n ?? '').trim().split(/\s+/)[0] || 'cher client'

// ─── One message ─────────────────────────────────────────────────────────────

export interface Outgoing {
  kind: WaKind
  client: ClientRow
  appointmentId?: string | null
  dedupe: string
  vars: string[]
}

export interface RunStats { sent: number; failed: number; skipped: number }

/** Claims, sends and records one message. Returns 'sent' | 'failed' | 'dup'. */
export async function sendOne(db: SupabaseClient, shop: WaShop, s: WaSettings, m: Outgoing, templateOverride?: { name: string; language: string }): Promise<'sent' | 'failed' | 'dup' | 'bad'> {
  const template = templateOverride?.name ?? (m.kind === 'test' ? 'hello_world' : WA_TEMPLATES[m.kind])
  const body = templateBody({ phone: m.client.phone, template, language: templateOverride?.language ?? (m.kind === 'test' ? 'en_US' : 'fr'), vars: m.vars })
  if (!body) return 'bad'
  const category = categoryOf(m.kind)
  const { data: claim, error: claimErr } = await db.from('wa_messages').insert({
    business_id: shop.id, client_id: m.client.id || null, appointment_id: m.appointmentId ?? null,
    kind: m.kind, category, dedupe_key: m.dedupe, status: 'sending',
  }).select('id').single()
  if (claimErr || !claim) {
    if (claimErr?.code !== '23505') console.error('[wa] claim:', JSON.stringify({ businessId: shop.id, kind: m.kind, error: claimErr?.message }))
    return 'dup'
  }
  const res = await graphSend(body, { phoneNumberId: shop.meta_whatsapp_phone_number_id!, accessToken: shop.meta_whatsapp_access_token! })
  const now = new Date().toISOString()
  if (res.ok) {
    await db.from('wa_messages').update({ status: 'sent', wamid: res.wamid, cost_usd: priceOf(m.kind, s), updated_at: now }).eq('id', claim.id)
    return 'sent'
  }
  console.error('[wa] send failed:', JSON.stringify({ businessId: shop.id, kind: m.kind, code: res.code, error: res.error }))
  await db.from('wa_messages').update({ status: 'failed', error_code: res.code, error: res.error, updated_at: now }).eq('id', claim.id)
  if (m.client.id) await applyClientError(db, shop.id, m.client.id, res.code)
  return 'failed'
}

export async function applyClientError(db: SupabaseClient, businessId: string, clientId: string, code: number | null) {
  const change = clientChangeForError(code)
  if (!change) return
  const now = new Date().toISOString()
  if (change.wa_status) await db.from('clients').update({ wa_status: change.wa_status, wa_status_at: now }).eq('id', clientId).eq('business_id', businessId)
  if (change.stopped) await db.from('clients').update({ wa_stopped_at: now, wa_marketing: false }).eq('id', clientId).eq('business_id', businessId)
}

// ─── The run ─────────────────────────────────────────────────────────────────

export interface RunOptions {
  now?: Date
  /** Only this shop (booking, move answer, owner's button). */
  businessId?: string
  /** Only these kinds (a booking only needs 'confirm'). */
  kinds?: WaKind[]
  /** Ask Meta for the number's quality (the cron does it about once an hour). */
  checkQuality?: boolean
}

function unwrap<T>(v: T | T[] | null | undefined): T | null {
  return (Array.isArray(v) ? v[0] : v) ?? null
}

export async function runWhatsApp(db: SupabaseClient, opts: RunOptions = {}): Promise<RunStats> {
  const stats: RunStats = { sent: 0, failed: 0, skipped: 0 }
  let q = db.from('businesses').select(SHOP_COLS).eq('wa_enabled', true)
  if (opts.businessId) q = q.eq('id', opts.businessId)
  const { data: shops, error } = await q
  if (error) { console.error('[wa] load shops:', error.message); return stats }
  for (const shop of ((shops ?? []) as WaShop[]).filter((b) => isBarbershopMode(b) && waConnected(b))) {
    try {
      await runShop(db, shop, opts, stats)
    } catch (e) {
      console.error('[wa] shop run:', shop.id, e instanceof Error ? e.message : e)
    }
  }
  return stats
}

async function runShop(db: SupabaseClient, shop: WaShop, opts: RunOptions, stats: RunStats) {
  const now = opts.now ?? new Date()
  const nowMs = now.getTime()
  const tz = shop.timezone || 'Africa/Tunis'
  const s = parseWaSettings(shop.wa_settings)
  const want = (k: WaKind) => (!opts.kinds || opts.kinds.includes(k)) && kindSwitchOn(s, k)
  let pause = (shop.wa_pause as WaPause) ?? null

  // Spam protection: ask Meta how the number is doing, and stop sending before Meta does.
  if (opts.checkQuality) {
    const info = await graphPhoneInfo({ phoneNumberId: shop.meta_whatsapp_phone_number_id!, accessToken: shop.meta_whatsapp_access_token! })
    if (info.ok && info.quality) {
      const next = escalatePause(pause, pauseForQuality(info.quality))
      const patch: Record<string, unknown> = { wa_quality: info.quality.toUpperCase() }
      if (next !== pause) Object.assign(patch, { wa_pause: next, wa_pause_reason: `quality_${info.quality.toLowerCase()}`, wa_paused_at: now.toISOString() })
      await db.from('businesses').update(patch).eq('id', shop.id)
      pause = next
    }
  }

  const monthStart = `${localYmd(now, tz).slice(0, 8)}01`
  const { data: monthRows } = await db.from('wa_messages').select('kind, category, status, cost_usd, created_at')
    .eq('business_id', shop.id).gte('created_at', new Date(Date.parse(`${monthStart}T00:00:00Z`) - 14 * H).toISOString())
  const monthOnly = (monthRows ?? []).filter((r) => localYmd(new Date(r.created_at as string), tz) >= monthStart)
  const usage = usageOf(monthOnly as never, s)
  const localNowMin = minutesInTimezone(now.toISOString(), tz)
  const todayYmd = localYmd(now, tz)
  const shopName = shop.name?.trim() || 'le salon'

  const go = async (m: Outgoing, timed: boolean) => {
    if (!allowedByPause(m.kind, pause) || !budgetAllows(m.kind, usage, s) || clientBlock(m.client, m.kind)) { stats.skipped++; return }
    if (timed && !inSendHours(localNowMin, s)) { stats.skipped++; return }
    const r = await sendOne(db, shop, s, m)
    if (r === 'sent') { stats.sent++; usage.costUsd += priceOf(m.kind, s) } else if (r === 'failed') stats.failed++
  }

  // 1. Booking confirmed — new visits of the last 2 hours (any time of day: the client just booked).
  //    Not the visits made by the "client fidèle" generator (that runs at night) nor move requests (they get
  //    their answer instead).
  if (want('confirm')) {
    const { data } = await db.from('appointments')
      .select(`id, starts_at, status, move_state, recurring_id, clients(${CLIENT_COLS})`)
      .eq('business_id', shop.id).in('status', ['pending', 'confirmed']).is('move_state', null).is('recurring_id', null)
      .gte('created_at', new Date(nowMs - 2 * H).toISOString()).gt('starts_at', now.toISOString()).limit(100)
    for (const a of data ?? []) {
      const c = unwrap(a.clients as unknown as ClientRow)
      if (!c) continue
      await go({ kind: 'confirm', client: c, appointmentId: a.id, dedupe: dedupeKey('confirm', { appointmentId: a.id }),
        vars: [firstName(c.name), fmtDay(a.starts_at, tz), fmtTime(a.starts_at, tz), shopName] }, false)
    }
  }

  // 2. Move answered (by the barber, the owner or the automatic choice) in the last 12 hours.
  if (want('move_ok') || want('move_no')) {
    const { data } = await db.from('appointments')
      .select(`id, starts_at, move_of, move_state, clients(${CLIENT_COLS})`)
      .eq('business_id', shop.id).in('move_state', ['accepted', 'auto_accepted', 'refused', 'auto_refused'])
      .gte('updated_at', new Date(nowMs - 12 * H).toISOString()).limit(100)
    const oldIds = (data ?? []).map((a) => a.move_of).filter(Boolean) as string[]
    const { data: olds } = oldIds.length
      ? await db.from('appointments').select('id, starts_at, status').eq('business_id', shop.id).in('id', oldIds)
      : { data: [] as { id: string; starts_at: string; status: string }[] }
    const oldById = new Map((olds ?? []).map((o) => [o.id, o]))
    for (const a of data ?? []) {
      const c = unwrap(a.clients as unknown as ClientRow)
      if (!c) continue
      const accepted = a.move_state === 'accepted' || a.move_state === 'auto_accepted'
      const kind: WaKind = accepted ? 'move_ok' : 'move_no'
      if (!want(kind)) continue
      // Refused: the client keeps his old visit; tell him its time (only if it is still to come).
      const at = accepted ? a.starts_at : oldById.get(a.move_of as string)?.starts_at
      const old = oldById.get(a.move_of as string)
      if (!at || Date.parse(at) <= nowMs || (!accepted && old && !['pending', 'confirmed'].includes(old.status))) { stats.skipped++; continue }
      await go({ kind, client: c, appointmentId: a.id, dedupe: dedupeKey(kind, { appointmentId: a.id }),
        vars: [firstName(c.name), fmtDay(at, tz), fmtTime(at, tz), shopName] }, true)
    }
  }

  // 3. Cancelled by the salon — a visit still to come, cancelled in the last 12 hours. Not a refused move request
  //    (told by move_no) and not an old visit replaced by an accepted move (told by move_ok).
  if (want('cancel')) {
    const { data } = await db.from('appointments')
      .select(`id, starts_at, move_state, clients(${CLIENT_COLS})`)
      .eq('business_id', shop.id).eq('status', 'cancelled').is('move_state', null)
      .gte('updated_at', new Date(nowMs - 12 * H).toISOString()).gt('starts_at', now.toISOString()).limit(100)
    const ids = (data ?? []).map((a) => a.id)
    const { data: replaced } = ids.length
      ? await db.from('appointments').select('move_of').eq('business_id', shop.id).in('move_of', ids).in('move_state', ['accepted', 'auto_accepted'])
      : { data: [] as { move_of: string }[] }
    const moved = new Set((replaced ?? []).map((r) => r.move_of as string))
    for (const a of data ?? []) {
      const c = unwrap(a.clients as unknown as ClientRow)
      if (!c || moved.has(a.id)) continue
      await go({ kind: 'cancel', client: c, appointmentId: a.id, dedupe: dedupeKey('cancel', { appointmentId: a.id }),
        vars: [firstName(c.name), fmtDay(a.starts_at, tz), fmtTime(a.starts_at, tz), shopName, bookingUrl(shop.slug)] }, true)
    }
  }

  // 4. Reminder X hours before (or the evening before). Skips visits already reminded by hand on Aujourd'hui
  //    or by the older automatic reminder (SPEC 4.32).
  if (want('reminder')) {
    const { data } = await db.from('appointments')
      .select(`id, starts_at, created_at, status, move_state, clients(${CLIENT_COLS})`)
      .eq('business_id', shop.id).in('status', ['pending', 'confirmed'])
      .gt('starts_at', now.toISOString()).lt('starts_at', new Date(nowMs + 40 * H).toISOString()).limit(300)
    const rows = data ?? []
    const refs = rows.map((a) => reminderRef(a.id, a.starts_at))
    const { data: marks } = refs.length
      ? await db.from('notification_log').select('ref_id').eq('business_id', shop.id).in('type', [REMINDER_TYPE, AUTO_REMINDER_TYPE]).in('ref_id', refs)
      : { data: [] as { ref_id: string }[] }
    const byHand = new Set((marks ?? []).map((m) => m.ref_id as string))
    for (const a of rows) {
      const c = unwrap(a.clients as unknown as ClientRow)
      if (!c || byHand.has(reminderRef(a.id, a.starts_at))) continue
      const startYmd = localYmd(new Date(a.starts_at), tz)
      const dayDiff = Math.round((Date.parse(`${startYmd}T12:00:00Z`) - Date.parse(`${todayYmd}T12:00:00Z`)) / (24 * H))
      if (!reminderDue(a, nowMs, s, { nowMin: localNowMin, startMin: minutesInTimezone(a.starts_at, tz), dayDiff })) continue
      const when = dayDiff === 0 ? "aujourd'hui" : dayDiff === 1 ? `demain, ${fmtDay(a.starts_at, tz)},` : `le ${fmtDay(a.starts_at, tz)}`
      // Reminders follow reminderDue's own hours (it already handles the evening before).
      await go({ kind: 'reminder', client: c, appointmentId: a.id, dedupe: dedupeKey('reminder', { appointmentId: a.id, startsAt: a.starts_at }),
        vars: [firstName(c.name), when, fmtTime(a.starts_at, tz), shopName] }, false)
    }
  }

  // 5. Big delay — today's visits starting in 20 min to 3 h whose estimated delay reached the threshold. Once
  //    per visit. Uses the same estimate as the public page (SPEC 4.16); nothing when it looks unreliable.
  if (want('delay')) {
    const dayStart = new Date(nowMs - 14 * H).toISOString()
    const { data } = await db.from('appointments')
      .select(`id, employee_id, starts_at, ends_at, status, closed_at, clients(${CLIENT_COLS})`)
      .eq('business_id', shop.id).gte('starts_at', dayStart).lt('starts_at', new Date(nowMs + 14 * H).toISOString()).limit(500)
    const today = (data ?? []).filter((a) => localYmd(new Date(a.starts_at), tz) === todayYmd)
    const byBarber = new Map<string, typeof today>()
    for (const a of today) {
      const k = (a.employee_id as string | null) ?? '-'
      byBarber.set(k, [...(byBarber.get(k) ?? []), a])
    }
    for (const list of byBarber.values()) {
      const est = estimateDelays(list as unknown as DelayAppt[], nowMs)
      if (est.stale) continue
      for (const a of list) {
        const start = Date.parse(a.starts_at)
        const delay = est.delayMin[a.id]
        if (delay === undefined || delay < s.delayMin || start - nowMs < 20 * MIN || start - nowMs > 3 * H) continue
        const c = unwrap(a.clients as unknown as ClientRow)
        if (!c) continue
        const minutes = Math.floor(delay / 5) * 5
        await go({ kind: 'delay', client: c, appointmentId: a.id, dedupe: dedupeKey('delay', { appointmentId: a.id }),
          vars: [firstName(c.name), shopName, String(minutes), fmtTime(est.start[a.id], tz)] }, false)
      }
    }
  }

  // 6. "Revenez" (marketing) — only when allowed by the owner, the protection and the budget; inside the send
  //    hours; at most marketingDailyMax a day; once per absence (dedupe on the last visit day).
  if (want('comeback') && allowedByPause('comeback', pause) && inSendHours(localNowMin, s)) {
    const { count: sentToday } = await db.from('wa_messages').select('id', { count: 'exact', head: true })
      .eq('business_id', shop.id).eq('kind', 'comeback').gte('created_at', new Date(nowMs - 24 * H).toISOString())
    let room = s.marketingDailyMax - (sentToday ?? 0)
    if (room > 0) {
      const { data: clients } = await db.from('clients').select(CLIENT_COLS)
        .eq('business_id', shop.id).eq('wa_marketing', true).is('wa_stopped_at', null).limit(2000)
      const ids = (clients ?? []).map((c) => c.id as string)
      const visits = new Map<string, string[]>()
      const coming = new Set<string>()
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200)
        const { data: ap } = await db.from('appointments').select('client_id, starts_at, status')
          .eq('business_id', shop.id).in('client_id', chunk)
          .gte('starts_at', new Date(nowMs - 400 * 24 * H).toISOString())
        for (const a of ap ?? []) {
          const cid = a.client_id as string
          if (['completed', 'paid'].includes(a.status as string)) visits.set(cid, [...(visits.get(cid) ?? []), localYmd(new Date(a.starts_at as string), tz)])
          else if (['pending', 'confirmed'].includes(a.status as string) && Date.parse(a.starts_at as string) > nowMs) coming.add(cid)
        }
      }
      for (const c of (clients ?? []) as ClientRow[]) {
        if (room <= 0) break
        const due = comebackDue(visits.get(c.id) ?? [], todayYmd, coming.has(c.id), s)
        if (!due) continue
        const before = stats.sent
        await go({ kind: 'comeback', client: c, dedupe: dedupeKey('comeback', { clientId: c.id, lastYmd: due.lastYmd }),
          vars: [firstName(c.name), String(due.days), shopName, bookingUrl(shop.slug)] }, true)
        if (stats.sent > before) room--
      }
    }
  }
}

/** Last time the cron asked Meta for the quality, per server instance (about once an hour is plenty). */
let lastQualityCheck = 0
export function qualityCheckDue(nowMs: number = Date.now()): boolean {
  if (nowMs - lastQualityCheck < 55 * MIN) return false
  lastQualityCheck = nowMs
  return true
}

/** Everything about the shop's WhatsApp the settings card needs (never the token or the secret). */
export async function loadShopForWa(db: SupabaseClient, businessId: string): Promise<WaShop | null> {
  const { data } = await db.from('businesses').select(SHOP_COLS).eq('id', businessId).maybeSingle()
  return (data as WaShop | null) ?? null
}
