// WhatsApp messages to clients (docs/barbershop-mode/SPEC.md 4.36). Pure rules only, unit-tested in
// tests/unit/barbershop-wa.spec.ts. Sending runs in lib/barbershop-wa-run.ts; Meta's answers come back through
// app/api/wa/hook/[businessId]/route.ts. Safe to import in the browser (no secrets, no Node modules).
//
// The salon sends from its OWN WhatsApp Business number. Every message is an approved Meta template (a business
// may not start a chat with free text). Two kinds of price:
//   utility   : about a booking the client made (confirmation, move, cancellation, reminder, delay)  ~ $0.004
//   marketing : "come back" (revenez)                                                                ~ $0.0225
// Meta charges only messages that are delivered.

import { whatsappNumber } from '@/lib/phone'

export type WaKind = 'confirm' | 'move_ok' | 'move_no' | 'cancel' | 'reminder' | 'delay' | 'comeback' | 'test'
export type WaCategory = 'utility' | 'marketing'
export type WaPause = 'marketing' | 'all' | null

export const WA_KINDS: Exclude<WaKind, 'test'>[] = ['confirm', 'move_ok', 'move_no', 'cancel', 'reminder', 'delay', 'comeback']

export function categoryOf(kind: WaKind): WaCategory {
  return kind === 'comeback' ? 'marketing' : 'utility'
}

/**
 * Template names to create in Meta (WhatsApp Manager → Modèles), language French ("fr"). The salon creates them
 * once; the variables must be in this order (see WA_TEMPLATE_TEXT for the suggested text).
 */
export const WA_TEMPLATES: Record<Exclude<WaKind, 'test'>, string> = {
  confirm: 'hj_confirmation',
  move_ok: 'hj_deplacement_accepte',
  move_no: 'hj_deplacement_refuse',
  cancel: 'hj_annulation',
  reminder: 'hj_rappel',
  delay: 'hj_retard',
  comeback: 'hj_revenez',
}

/** Suggested template texts (what the salon pastes in Meta). {{n}} = the variables sent by templateBody(). */
export const WA_TEMPLATE_TEXT: Record<Exclude<WaKind, 'test'>, string> = {
  confirm: 'Bonjour {{1}}, votre rendez-vous chez {{4}} est confirmé : {{2}} à {{3}}. À bientôt !',
  move_ok: 'Bonjour {{1}}, votre demande de changement est acceptée. Nouveau rendez-vous chez {{4}} : {{2}} à {{3}}.',
  move_no: "Bonjour {{1}}, votre demande de changement n'a pas pu être acceptée. Votre rendez-vous chez {{4}} reste {{2}} à {{3}}.",
  cancel: 'Bonjour {{1}}, votre rendez-vous chez {{4}} du {{2}} à {{3}} a été annulé. Pour reprendre un rendez-vous : {{5}}',
  reminder: 'Bonjour {{1}}, petit rappel : vous avez rendez-vous chez {{4}} {{2}} à {{3}}. À bientôt !',
  delay: 'Bonjour {{1}}, {{2}} a environ {{3}} minutes de retard aujourd\'hui. Votre passage est prévu vers {{4}}. Merci de votre patience !',
  comeback: 'Bonjour {{1}}, cela fait {{2}} jours depuis votre dernière visite chez {{3}}. Réservez votre prochaine coupe ici : {{4}}',
}

/** Still sent when the spam protection stopped everything else: the client must know about his booking. */
export const ESSENTIAL: ReadonlySet<WaKind> = new Set<WaKind>(['confirm', 'cancel', 'move_ok', 'move_no', 'test'])

// ─── Settings ────────────────────────────────────────────────────────────────

export interface WaSettings {
  confirm: boolean
  move: boolean
  cancel: boolean
  reminder: boolean
  /** Hours before the visit; 0 = the evening before (18:00–21:00). */
  reminderHours: number
  delay: boolean
  /** A delay message is sent once the estimated delay reaches this many minutes. */
  delayMin: number
  comeback: boolean
  /** "Revenez" is sent this many days after the client's usual rhythm is passed. */
  comebackGraceDays: number
  /** Only clients with at least this many visits (enough to know their rhythm). */
  comebackMinVisits: number
  /** Most "revenez" messages per day for the whole salon. */
  marketingDailyMax: number
  /** Monthly budget in US dollars: marketing stops when the month's estimated cost reaches it. */
  budgetUsd: number
  priceUtility: number
  priceMarketing: number
  /** Reminders, moves, cancellations and marketing only go out between these hours (shop time). */
  sendFromHour: number
  sendUntilHour: number
}

export const WA_DEFAULTS: WaSettings = {
  confirm: true, move: true, cancel: true, reminder: true, reminderHours: 3, delay: true, delayMin: 20,
  comeback: false, comebackGraceDays: 5, comebackMinVisits: 3, marketingDailyMax: 20,
  budgetUsd: 10, priceUtility: 0.004, priceMarketing: 0.0225, sendFromHour: 9, sendUntilHour: 20,
}

export const REMINDER_HOURS = [0, 1, 2, 3, 6, 12, 24] as const
export const DELAY_CHOICES = [15, 20, 30, 45, 60] as const
export const GRACE_CHOICES = [3, 5, 7, 14] as const
export const MIN_VISITS_CHOICES = [2, 3, 5] as const
export const DAILY_MAX_CHOICES = [5, 10, 20, 50] as const

const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
function pick<T extends number>(v: unknown, allowed: readonly T[], d: T): T {
  return typeof v === 'number' && (allowed as readonly number[]).includes(v) ? (v as T) : d
}
function num(v: unknown, min: number, max: number, d: number): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : d
}

/** Reads businesses.wa_settings: anything missing or wrong falls back to the default. */
export function parseWaSettings(raw: unknown): WaSettings {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const d = WA_DEFAULTS
  const from = num(r.sendFromHour, 6, 12, d.sendFromHour)
  const until = num(r.sendUntilHour, 17, 23, d.sendUntilHour)
  return {
    confirm: bool(r.confirm, d.confirm),
    move: bool(r.move, d.move),
    cancel: bool(r.cancel, d.cancel),
    reminder: bool(r.reminder, d.reminder),
    reminderHours: pick(r.reminderHours, REMINDER_HOURS, 3),
    delay: bool(r.delay, d.delay),
    delayMin: pick(r.delayMin, DELAY_CHOICES, 20),
    comeback: bool(r.comeback, d.comeback),
    comebackGraceDays: pick(r.comebackGraceDays, GRACE_CHOICES, 5),
    comebackMinVisits: pick(r.comebackMinVisits, MIN_VISITS_CHOICES, 3),
    marketingDailyMax: pick(r.marketingDailyMax, DAILY_MAX_CHOICES, 20),
    budgetUsd: num(r.budgetUsd, 0, 1000, d.budgetUsd),
    priceUtility: num(r.priceUtility, 0, 1, d.priceUtility),
    priceMarketing: num(r.priceMarketing, 0, 1, d.priceMarketing),
    sendFromHour: Math.floor(from),
    sendUntilHour: Math.floor(until),
  }
}

export type WaPreset = 'essentiel' | 'complet' | 'marketing'

/** Ready-made modes: only the switches change, the numbers (hours, minutes, budget) are kept. */
export function applyPreset(s: WaSettings, preset: WaPreset): WaSettings {
  const utility = { confirm: true, move: true, cancel: true, reminder: true }
  if (preset === 'essentiel') return { ...s, ...utility, delay: false, comeback: false }
  if (preset === 'complet') return { ...s, ...utility, delay: true, comeback: false }
  return { ...s, ...utility, delay: true, comeback: true }
}

/** Which preset the switches match, or null when the owner mixed them by hand. */
export function presetOf(s: WaSettings): WaPreset | null {
  for (const p of ['essentiel', 'complet', 'marketing'] as WaPreset[]) {
    const t = applyPreset(s, p)
    if (t.confirm === s.confirm && t.move === s.move && t.cancel === s.cancel && t.reminder === s.reminder
      && t.delay === s.delay && t.comeback === s.comeback) return p
  }
  return null
}

/** The owner's switch for this kind of message. */
export function kindSwitchOn(s: WaSettings, kind: WaKind): boolean {
  switch (kind) {
    case 'confirm': return s.confirm
    case 'move_ok': case 'move_no': return s.move
    case 'cancel': return s.cancel
    case 'reminder': return s.reminder
    case 'delay': return s.delay
    case 'comeback': return s.comeback
    case 'test': return true
  }
}

// ─── Spam protection ─────────────────────────────────────────────────────────

/** May this kind go out while the shop is paused? */
export function allowedByPause(kind: WaKind, pause: WaPause): boolean {
  if (pause === 'all') return ESSENTIAL.has(kind)
  if (pause === 'marketing') return categoryOf(kind) !== 'marketing'
  return true
}

const PAUSE_RANK: Record<string, number> = { marketing: 1, all: 2 }

/** Only ever makes the pause stronger; going back is the owner's "Reprendre". */
export function escalatePause(current: WaPause, wanted: WaPause): WaPause {
  if (!wanted) return current
  return (PAUSE_RANK[wanted] ?? 0) > (PAUSE_RANK[current ?? ''] ?? 0) ? wanted : current
}

/** Meta's quality rating (GET phone number: quality_rating) → the pause it calls for. */
export function pauseForQuality(rating: string | null | undefined): WaPause {
  const r = (rating ?? '').toUpperCase()
  if (r === 'RED' || r === 'LOW') return 'all'
  if (r === 'YELLOW' || r === 'MEDIUM') return 'marketing'
  return null
}

/** Webhook phone_number_quality_update event → pause. FLAGGED = quality dropped, DOWNGRADE = sending limit lowered. */
export function pauseForQualityEvent(event: string | null | undefined): WaPause {
  const e = (event ?? '').toUpperCase()
  if (e === 'DOWNGRADE') return 'all'
  if (e === 'FLAGGED') return 'marketing'
  return null
}

// ─── Clients ─────────────────────────────────────────────────────────────────

export interface WaClient {
  phone: string | null
  wa_optin: boolean | null
  wa_marketing: boolean | null
  wa_status: string | null
  wa_stopped_at: string | null
}

export type ClientBlock = 'no_phone' | 'no_optin' | 'unreachable' | 'stopped' | null

/** Why this client may not get this kind of message (null = he may). */
export function clientBlock(c: WaClient | null | undefined, kind: WaKind): ClientBlock {
  if (!c || !whatsappNumber(c.phone)) return 'no_phone'
  if (c.wa_status === 'unreachable') return 'unreachable'
  if (categoryOf(kind) === 'marketing') {
    if (c.wa_stopped_at) return 'stopped'
    if (!c.wa_marketing) return 'no_optin'
    return null
  }
  return c.wa_optin ? null : 'no_optin'
}

/** "STOP" in the ways clients write it (French, English, Tunisian Arabic / Arabizi). */
export function isStopText(text: string | null | undefined): boolean {
  const t = (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').trim()
  if (!t) return false
  const words = new Set(t.split(/\s+/))
  return ['stop', 'stopp', 'arret', 'arreter', 'unsubscribe', 'desabonner', 'desinscrire', 'ستوب', 'توقف', 'وقف'].some((w) => words.has(w))
    && t.split(/\s+/).length <= 4
}

/** "START" / "reprendre": the client asks for the offers again. */
export function isStartText(text: string | null | undefined): boolean {
  const t = (text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').trim()
  return t === 'start' || t === 'reprendre' || t === 'demarrer'
}

/** Meta error codes we act on. */
export const ERR_UNREACHABLE = 131026 // not a WhatsApp number, old app, terms not accepted… (not proof of a fake number)
export const ERR_STOPPED_MARKETING = 131050 // the client chose to stop marketing messages from this business
export const ERR_MARKETING_CAP = 131049 // Meta's own limit of marketing messages per person

/** What a failed message changes on the client. */
export function clientChangeForError(code: number | null | undefined): { wa_status?: 'unreachable'; stopped?: true } | null {
  if (code === ERR_UNREACHABLE) return { wa_status: 'unreachable' }
  if (code === ERR_STOPPED_MARKETING) return { stopped: true }
  return null
}

// ─── When ────────────────────────────────────────────────────────────────────

export function inSendHours(localMinutes: number, s: WaSettings): boolean {
  return localMinutes >= s.sendFromHour * 60 && localMinutes < s.sendUntilHour * 60
}

export interface WaApptLite {
  id: string
  starts_at: string
  created_at: string
  status: string
  move_state?: string | null
}

const MIN = 60_000
const OPEN = new Set(['pending', 'confirmed'])
/** Booked this close to the reminder time (or later): the confirmation is enough, no reminder. */
export const REMINDER_SKIP_IF_BOOKED_WITHIN_MIN = 30
/** The evening before: same window as SPEC 4.32. */
export const EVE_FROM_MIN = 18 * 60
export const EVE_UNTIL_MIN = 21 * 60

/**
 * Should the reminder for this visit go out now?
 * - hours mode: from (start − hours) until the start, inside the send hours. A visit so early that its reminder
 *   time falls before the send hours (9:00 visit, 3 h before = 6:00) is reminded the evening before instead.
 * - evening mode (0): the day before, 18:00–21:00.
 * `localNowMin`/`localStartMin` = minutes since midnight in the shop's time zone; `dayDiff` = start day − today.
 */
export function reminderDue(a: WaApptLite, nowMs: number, s: WaSettings, local: { nowMin: number; startMin: number; dayDiff: number }): boolean {
  if (!OPEN.has(a.status) || a.move_state === 'requested') return false
  const start = Date.parse(a.starts_at)
  if (!(start > nowMs)) return false
  const eveningBefore = local.dayDiff === 1 && local.nowMin >= EVE_FROM_MIN && local.nowMin < EVE_UNTIL_MIN
  if (s.reminderHours === 0) {
    return eveningBefore && nowMs - Date.parse(a.created_at) >= REMINDER_SKIP_IF_BOOKED_WITHIN_MIN * MIN
  }
  const lead = s.reminderHours * 60
  if (start - Date.parse(a.created_at) < (lead + REMINDER_SKIP_IF_BOOKED_WITHIN_MIN) * MIN) return false
  const dueMs = start - lead * MIN
  let dueMin = local.startMin - lead // clock time the reminder is due at (maybe the day before)
  while (dueMin < 0) dueMin += 1440
  const from = s.sendFromHour * 60
  const until = s.sendUntilHour * 60
  if (dueMin >= from && dueMin < until) return nowMs >= dueMs && inSendHours(local.nowMin, s)
  // Due too early in the morning (9:00 visit, 3 h before = 6:00): the evening before, or as soon as the send
  // hours start if that evening was missed.
  if (dueMin < from) return eveningBefore || (nowMs >= dueMs && inSendHours(local.nowMin, s))
  // Due too late in the evening: sent a little earlier, in the last hour of the send hours.
  return nowMs >= dueMs - (dueMin - until + 60) * MIN && inSendHours(local.nowMin, s)
}

// ─── "Revenez" (marketing) ───────────────────────────────────────────────────

const DAY = 86_400_000
/** Clients gone longer than this are not chased (they left, or changed salon): no money spent on them. */
export const COMEBACK_MAX_DAYS = 120

/**
 * The client's usual rhythm: the average number of days between his visits (visit days, any order, duplicates
 * on the same day counted once). Null when there are fewer than `minVisits` visits.
 */
export function averageGapDays(visitYmds: string[], minVisits: number): number | null {
  const days = [...new Set(visitYmds)].sort()
  if (days.length < Math.max(2, minVisits)) return null
  const t = days.map((d) => Date.parse(`${d}T12:00:00Z`))
  const gaps = t.slice(1).map((v, i) => (v - t[i]) / DAY)
  return gaps.reduce((a, b) => a + b, 0) / gaps.length
}

/**
 * "Revenez" is due when the days since the last visit pass the client's rhythm + the grace days, he has no
 * coming booking, and he is not gone for good (≤ COMEBACK_MAX_DAYS). Returns the days since the last visit
 * (for the message) or null.
 */
export function comebackDue(visitYmds: string[], todayYmd: string, hasComingBooking: boolean, s: WaSettings): { days: number; lastYmd: string } | null {
  if (hasComingBooking) return null
  const avg = averageGapDays(visitYmds, s.comebackMinVisits)
  if (avg === null) return null
  const lastYmd = [...visitYmds].sort().at(-1)!
  const days = Math.round((Date.parse(`${todayYmd}T12:00:00Z`) - Date.parse(`${lastYmd}T12:00:00Z`)) / DAY)
  if (days > COMEBACK_MAX_DAYS) return null
  return days >= Math.ceil(avg) + s.comebackGraceDays ? { days, lastYmd } : null
}

// ─── Never twice ─────────────────────────────────────────────────────────────

/** Unique per shop (wa_messages.dedupe_key). A moved visit gets a new reminder for its new time. */
export function dedupeKey(kind: WaKind, ref: { appointmentId?: string; startsAt?: string; clientId?: string; lastYmd?: string; nonce?: string }): string {
  switch (kind) {
    case 'reminder': return `reminder:${ref.appointmentId}@${Date.parse(ref.startsAt ?? '')}`
    case 'comeback': return `comeback:${ref.clientId}:${ref.lastYmd}`
    case 'test': return `test:${ref.nonce}`
    default: return `${kind}:${ref.appointmentId}`
  }
}

// ─── Message body ────────────────────────────────────────────────────────────

/** Meta Cloud API body for a template. Variables are sent in order ({{1}}, {{2}}…). Null if the number is unusable. */
export function templateBody(opts: { phone: string | null | undefined; template: string; language?: string; vars: string[] }): Record<string, unknown> | null {
  const to = whatsappNumber(opts.phone)
  if (!to || !opts.template.trim()) return null
  return {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: opts.template.trim(),
      language: { code: opts.language?.trim() || 'fr' },
      ...(opts.vars.length ? { components: [{ type: 'body', parameters: opts.vars.map((v) => ({ type: 'text', text: (v ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || '-' })) }] } : {}),
    },
  }
}

// ─── Usage and cost ──────────────────────────────────────────────────────────

/** 1 US$ in Tunisian dinars, only to show an order of magnitude (it moves). */
export const USD_TND = 3

export interface WaUsageRow { kind: string; category: string; status: string; cost_usd: number | string | null }

export interface WaUsage {
  byKind: Record<string, number>
  utility: number
  marketing: number
  failed: number
  costUsd: number
  /** 0–1+ share of the monthly budget (Infinity-safe: 0 budget = 0). */
  budgetShare: number
}

/** The month's messages. Failed ones are not charged by Meta and are counted apart. */
export function usageOf(rows: WaUsageRow[], s: WaSettings): WaUsage {
  const byKind: Record<string, number> = {}
  let utility = 0, marketing = 0, failed = 0, cost = 0
  for (const r of rows) {
    if (r.kind === 'test') continue
    if (r.status === 'failed') { failed++; continue }
    byKind[r.kind] = (byKind[r.kind] ?? 0) + 1
    if (r.category === 'marketing') marketing++
    else utility++
    cost += Number(r.cost_usd ?? 0)
  }
  const costUsd = Math.round(cost * 10000) / 10000
  return { byKind, utility, marketing, failed, costUsd, budgetShare: s.budgetUsd > 0 ? costUsd / s.budgetUsd : 0 }
}

export function priceOf(kind: WaKind, s: WaSettings): number {
  return categoryOf(kind) === 'marketing' ? s.priceMarketing : s.priceUtility
}

/** Marketing stops for the month once the estimated cost reaches the budget. Booking messages never stop for money. */
export function budgetAllows(kind: WaKind, usage: Pick<WaUsage, 'costUsd'>, s: WaSettings): boolean {
  if (categoryOf(kind) !== 'marketing') return true
  return usage.costUsd + s.priceMarketing <= s.budgetUsd
}

// ─── Webhook (Meta → us) ─────────────────────────────────────────────────────

export type WaHookEvent =
  | { type: 'status'; phoneNumberId: string | null; wamid: string; status: string; errorCode: number | null; errorTitle: string | null }
  | { type: 'message'; phoneNumberId: string | null; from: string; text: string; name: string | null }
  | { type: 'quality'; event: string; currentLimit: string | null }

const STATUS_RANK: Record<string, number> = { sending: 0, sent: 1, delivered: 2, read: 3, failed: 4 }

/** A later webhook may arrive first: never go back from "read" to "delivered". "failed" always wins. */
export function nextStatus(current: string, incoming: string): string {
  if (!(incoming in STATUS_RANK)) return current
  return (STATUS_RANK[incoming] ?? 0) > (STATUS_RANK[current] ?? 0) ? incoming : current
}

/** Flattens Meta's webhook JSON into the few events we use. Unknown shapes are ignored. */
export function parseWaHook(body: unknown): WaHookEvent[] {
  const out: WaHookEvent[] = []
  const entries = (body as { entry?: unknown[] } | null)?.entry
  if (!Array.isArray(entries)) return out
  for (const e of entries) {
    const changes = (e as { changes?: unknown[] })?.changes
    if (!Array.isArray(changes)) continue
    for (const ch of changes) {
      const { field, value } = (ch ?? {}) as { field?: string; value?: Record<string, unknown> }
      if (!value || typeof value !== 'object') continue
      if (field === 'phone_number_quality_update') {
        out.push({ type: 'quality', event: String(value.event ?? ''), currentLimit: value.current_limit ? String(value.current_limit) : null })
        continue
      }
      if (field !== 'messages') continue
      const pnid = (value.metadata as { phone_number_id?: string } | undefined)?.phone_number_id ?? null
      for (const st of Array.isArray(value.statuses) ? value.statuses : []) {
        const s = st as { id?: string; status?: string; errors?: { code?: number; title?: string; message?: string }[] }
        if (!s.id || !s.status) continue
        const err = Array.isArray(s.errors) ? s.errors[0] : undefined
        out.push({ type: 'status', phoneNumberId: pnid, wamid: s.id, status: s.status, errorCode: typeof err?.code === 'number' ? err.code : null, errorTitle: err?.title ?? err?.message ?? null })
      }
      const contacts = Array.isArray(value.contacts) ? value.contacts as { wa_id?: string; profile?: { name?: string } }[] : []
      for (const m of Array.isArray(value.messages) ? value.messages : []) {
        const msg = m as { from?: string; type?: string; text?: { body?: string }; button?: { text?: string; payload?: string }; interactive?: { button_reply?: { title?: string } } }
        if (!msg.from) continue
        const text = msg.text?.body ?? msg.button?.payload ?? msg.button?.text ?? msg.interactive?.button_reply?.title ?? ''
        const name = contacts.find((c) => c.wa_id === msg.from)?.profile?.name ?? null
        out.push({ type: 'message', phoneNumberId: pnid, from: msg.from, text, name })
      }
    }
  }
  return out
}
