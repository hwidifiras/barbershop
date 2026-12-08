'use server'

// Réglages → Notifications → WhatsApp (docs/barbershop-mode/SPEC.md 4.36). Owner only: every action resolves the
// signed-in owner's own shop on the server; nothing here trusts a shop id from the browser. The access token and
// the app secret are write-only: they are saved, never sent back to the browser (only "enregistré ✓").

import { randomBytes } from 'node:crypto'
import type { Database, Json } from '@/lib/supabase/database.types'
import { headers } from 'next/headers'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import { createServiceClient } from '@/lib/supabase/service'
import { isBarbershopMode } from '@/lib/vertical'
import { localYmd } from '@/lib/barbershop-today'
import { whatsappNumber } from '@/lib/phone'
import {
  graphPhoneInfo, runWhatsApp, sendOne, waConnected, bookingUrl, type RunStats, type WaShop,
} from '@/lib/barbershop-wa-run'
import {
  WA_KINDS, WA_TEMPLATES, parseWaSettings, usageOf, type WaKind, type WaSettings, type WaUsage,
} from '@/lib/barbershop-wa'

export interface WaRecent { id: string; kind: string; status: string; error_code: number | null; error: string | null; created_at: string; client: string | null }

export interface WaState {
  ok: true
  connected: boolean
  phoneNumberId: string | null
  hasToken: boolean
  hasSecret: boolean
  verifyToken: string | null
  webhookUrl: string
  enabled: boolean
  settings: WaSettings
  pause: 'marketing' | 'all' | null
  pauseReason: string | null
  quality: string | null
  usage: WaUsage
  recent: WaRecent[]
  optins: { utility: number; marketing: number; unreachable: number; stopped: number }
}

type Fail = { ok: false; error: string }
type BizUpdate = Database['public']['Tables']['businesses']['Update']

async function ownerShop(): Promise<{ id: string; timezone: string } | null> {
  const user = await getAuthUser()
  if (!user) return null
  const biz = await getBusinessForOwner(user.id)
  if (!biz || !isBarbershopMode(biz)) return null
  return { id: biz.id, timezone: biz.timezone ?? 'Africa/Tunis' }
}

const COLS = 'id, name, slug, timezone, type, barbershop_mode, wa_enabled, wa_settings, wa_pause, wa_pause_reason, wa_quality, wa_verify_token, meta_app_secret, meta_whatsapp_phone_number_id, meta_whatsapp_access_token'

type FullShop = WaShop & { wa_pause_reason: string | null; wa_verify_token: string | null; meta_app_secret: string | null }

async function loadFull(id: string): Promise<FullShop | null> {
  const { data, error } = await createServiceClient().from('businesses').select(COLS).eq('id', id).maybeSingle()
  if (error) return null
  return data as FullShop | null
}

async function webhookUrlFor(id: string): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'www.we-discipline.com'
  const proto = h.get('x-forwarded-proto') ?? 'https'
  return `${proto}://${host}/api/wa/hook/${id}`
}

export async function loadWa(): Promise<WaState | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const shop = await loadFull(me.id)
  if (!shop) return { ok: false, error: 'not_ready' }
  const db = createServiceClient()
  const settings = parseWaSettings(shop.wa_settings)
  const now = new Date()
  const monthStart = `${localYmd(now, me.timezone).slice(0, 8)}01`
  const [{ data: month }, { data: recent }, u, m, un, st] = await Promise.all([
    db.from('wa_messages').select('kind, category, status, cost_usd, created_at').eq('business_id', me.id)
      .gte('created_at', new Date(Date.parse(`${monthStart}T00:00:00Z`) - 14 * 3600_000).toISOString()),
    db.from('wa_messages').select('id, kind, status, error_code, error, created_at, clients(name)').eq('business_id', me.id)
      .order('created_at', { ascending: false }).limit(20),
    db.from('clients').select('id', { count: 'exact', head: true }).eq('business_id', me.id).eq('wa_optin', true),
    db.from('clients').select('id', { count: 'exact', head: true }).eq('business_id', me.id).eq('wa_marketing', true).is('wa_stopped_at', null),
    db.from('clients').select('id', { count: 'exact', head: true }).eq('business_id', me.id).eq('wa_status', 'unreachable'),
    db.from('clients').select('id', { count: 'exact', head: true }).eq('business_id', me.id).not('wa_stopped_at', 'is', null),
  ])
  const monthRows = (month ?? []).filter((r) => localYmd(new Date(r.created_at as string), me.timezone) >= monthStart)
  return {
    ok: true,
    connected: waConnected(shop),
    phoneNumberId: shop.meta_whatsapp_phone_number_id,
    hasToken: !!shop.meta_whatsapp_access_token?.trim(),
    hasSecret: !!shop.meta_app_secret?.trim(),
    verifyToken: shop.wa_verify_token,
    webhookUrl: await webhookUrlFor(me.id),
    enabled: !!shop.wa_enabled,
    settings,
    pause: (shop.wa_pause as WaState['pause']) ?? null,
    pauseReason: shop.wa_pause_reason,
    quality: shop.wa_quality ?? null,
    usage: usageOf(monthRows as never, settings),
    recent: (recent ?? []).map((r) => {
      const c = r.clients as unknown as { name: string | null } | { name: string | null }[] | null
      return {
        id: r.id as string, kind: r.kind as string, status: r.status as string, error_code: (r.error_code as number | null) ?? null,
        error: (r.error as string | null) ?? null, created_at: r.created_at as string, client: (Array.isArray(c) ? c[0]?.name : c?.name) ?? null,
      }
    }),
    optins: { utility: u.count ?? 0, marketing: m.count ?? 0, unreachable: un.count ?? 0, stopped: st.count ?? 0 },
  }
}

/** Saves the Meta connection. Empty fields keep the saved value (so the token is never shown again). */
export async function saveWaConnection(input: { phoneNumberId?: string; accessToken?: string; appSecret?: string }): Promise<{ ok: true } | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const shop = await loadFull(me.id)
  if (!shop) return { ok: false, error: 'not_ready' }
  const patch: BizUpdate = {}
  const pnid = input.phoneNumberId?.trim()
  if (pnid !== undefined && pnid !== '') {
    if (!/^\d{5,25}$/.test(pnid)) return { ok: false, error: 'bad_phone_number_id' }
    patch.meta_whatsapp_phone_number_id = pnid
  }
  const token = input.accessToken?.trim()
  if (token) {
    if (token.length < 20 || token.length > 1000 || /\s/.test(token)) return { ok: false, error: 'bad_token' }
    patch.meta_whatsapp_access_token = token
  }
  const secret = input.appSecret?.trim()
  if (secret) {
    if (!/^[0-9a-f]{16,128}$/i.test(secret)) return { ok: false, error: 'bad_secret' }
    patch.meta_app_secret = secret
  }
  if (!shop.wa_verify_token) patch.wa_verify_token = randomBytes(12).toString('hex')
  if (Object.keys(patch).length === 0) return { ok: true }
  const { error } = await createServiceClient().from('businesses').update(patch).eq('id', me.id)
  return error ? { ok: false, error: 'save_failed' } : { ok: true }
}

/** Asks Meta about the number: proves the ID and token work, and reads the quality. */
export async function checkWaConnection(): Promise<{ ok: true; name: string | null; number: string | null; quality: string | null; tier: string | null } | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const shop = await loadFull(me.id)
  if (!shop || !waConnected(shop)) return { ok: false, error: 'not_connected' }
  const info = await graphPhoneInfo({ phoneNumberId: shop.meta_whatsapp_phone_number_id!, accessToken: shop.meta_whatsapp_access_token! })
  if (!info.ok) return { ok: false, error: info.error }
  if (info.quality) await createServiceClient().from('businesses').update({ wa_quality: info.quality.toUpperCase() }).eq('id', me.id)
  return info
}

/** Main switch and the message settings. The switch only turns on once the number is connected. */
export async function saveWa(input: { enabled?: boolean; settings?: Partial<WaSettings> }): Promise<{ ok: true; settings: WaSettings } | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const shop = await loadFull(me.id)
  if (!shop) return { ok: false, error: 'not_ready' }
  const patch: BizUpdate = {}
  if (typeof input.enabled === 'boolean') {
    if (input.enabled && !waConnected(shop)) return { ok: false, error: 'not_connected' }
    patch.wa_enabled = input.enabled
  }
  let settings = parseWaSettings(shop.wa_settings)
  if (input.settings) {
    settings = parseWaSettings({ ...settings, ...input.settings })
    patch.wa_settings = settings as unknown as Json
  }
  if (Object.keys(patch).length === 0) return { ok: true, settings }
  const { error } = await createServiceClient().from('businesses').update(patch).eq('id', me.id)
  return error ? { ok: false, error: 'save_failed' } : { ok: true, settings }
}

/** "Reprendre": the owner lifts the spam-protection pause himself (never automatic). */
export async function resumeWa(): Promise<{ ok: true } | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const { error } = await createServiceClient().from('businesses')
    .update({ wa_pause: null, wa_pause_reason: null, wa_paused_at: null }).eq('id', me.id)
  return error ? { ok: false, error: 'save_failed' } : { ok: true }
}

const SAMPLE: Record<Exclude<WaKind, 'test'>, (shop: string, url: string) => string[]> = {
  confirm: (s) => ['Ali', 'samedi 12 décembre', '15:30', s],
  move_ok: (s) => ['Ali', 'samedi 12 décembre', '16:00', s],
  move_no: (s) => ['Ali', 'samedi 12 décembre', '15:30', s],
  cancel: (s, u) => ['Ali', 'samedi 12 décembre', '15:30', s, u],
  reminder: (s) => ['Ali', "aujourd'hui", '15:30', s],
  delay: (s) => ['Ali', s, '25', '15:55'],
  comeback: (s, u) => ['Ali', '35', s, u],
}

/**
 * Sends one test message to a number the owner types (with Meta's free test number, only the numbers added as
 * test recipients in Meta receive it). kind 'test' = Meta's ready-made "hello_world"; any other kind = that
 * template with sample values, to check it is approved and reads well. Counted apart (kind 'test').
 */
export async function sendWaTest(input: { phone: string; kind: WaKind }): Promise<{ ok: true; status: string } | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const shop = await loadFull(me.id)
  if (!shop || !waConnected(shop)) return { ok: false, error: 'not_connected' }
  if (!whatsappNumber(input.phone)) return { ok: false, error: 'bad_phone' }
  const kind = input.kind === 'test' || (WA_KINDS as string[]).includes(input.kind) ? input.kind : 'test'
  const name = shop.name?.trim() || 'le salon'
  const vars = kind === 'test' ? [] : SAMPLE[kind](name, bookingUrl(shop.slug))
  const r = await sendOne(createServiceClient(), shop, parseWaSettings(shop.wa_settings), {
    kind: 'test',
    client: { id: '', name: null, phone: input.phone, wa_optin: true, wa_marketing: true, wa_status: null, wa_stopped_at: null },
    dedupe: `test:${Date.now()}:${randomBytes(3).toString('hex')}`,
    vars,
  }, kind === 'test' ? undefined : { name: WA_TEMPLATES[kind], language: 'fr' })
  if (r === 'sent') return { ok: true, status: 'sent' }
  if (r === 'bad') return { ok: false, error: 'bad_phone' }
  const { data: last } = await createServiceClient().from('wa_messages').select('error, error_code')
    .eq('business_id', me.id).eq('kind', 'test').order('created_at', { ascending: false }).limit(1).maybeSingle()
  return { ok: false, error: last?.error ? `${last.error_code ?? ''} ${last.error}`.trim() : 'send_failed' }
}

/** "Vérifier maintenant": runs the same check as the 5-minute job, for this shop only. */
export async function runWaNow(): Promise<({ ok: true } & RunStats) | Fail> {
  const me = await ownerShop()
  if (!me) return { ok: false, error: 'forbidden' }
  const stats = await runWhatsApp(createServiceClient(), { businessId: me.id, checkQuality: true })
  return { ok: true, ...stats }
}
