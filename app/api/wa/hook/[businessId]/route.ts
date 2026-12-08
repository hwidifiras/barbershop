// Meta → us: what happened to the WhatsApp messages (docs/barbershop-mode/SPEC.md 4.36).
// One URL per salon (/api/wa/hook/<shop id>), pasted once in the salon's Meta app (WhatsApp → Configuration).
//   GET  : Meta checks the URL once ("hub.verify_token" must equal businesses.wa_verify_token).
//   POST : delivered / read / failed, clients' replies (STOP), and quality warnings. Every call is signed by
//          Meta with the app secret (X-Hub-Signature-256); unsigned or wrongly signed calls are refused.
// Always answers fast with 200 once the signature is good, or Meta keeps retrying.

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { normalizePhone } from '@/lib/phone'
import { sendPushToBusiness } from '@/lib/push'
import { applyClientError } from '@/lib/barbershop-wa-run'
import { waSignatureOk } from '@/lib/barbershop-wa-sign'
import { escalatePause, isStartText, isStopText, nextStatus, parseWaHook, pauseForQualityEvent, type WaPause } from '@/lib/barbershop-wa'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest, ctx: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await ctx.params
  const p = req.nextUrl.searchParams
  if (!UUID.test(businessId) || p.get('hub.mode') !== 'subscribe') return new NextResponse('forbidden', { status: 403 })
  const { data: shop } = await createServiceClient().from('businesses').select('wa_verify_token').eq('id', businessId).maybeSingle()
  const token = (shop as { wa_verify_token?: string | null } | null)?.wa_verify_token
  if (!token || p.get('hub.verify_token') !== token) return new NextResponse('forbidden', { status: 403 })
  return new NextResponse(p.get('hub.challenge') ?? '', { status: 200, headers: { 'Content-Type': 'text/plain' } })
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await ctx.params
  if (!UUID.test(businessId)) return new NextResponse('forbidden', { status: 403 })
  const raw = await req.text()
  const db = createServiceClient()
  const { data: shop } = await db.from('businesses')
    .select('id, meta_app_secret, meta_whatsapp_phone_number_id, wa_pause').eq('id', businessId).maybeSingle()
  const s = shop as { id: string; meta_app_secret: string | null; meta_whatsapp_phone_number_id: string | null; wa_pause: string | null } | null
  if (!s?.meta_app_secret || !waSignatureOk(raw, req.headers.get('x-hub-signature-256'), s.meta_app_secret)) {
    return new NextResponse('forbidden', { status: 403 })
  }
  let body: unknown
  try { body = JSON.parse(raw) } catch { return NextResponse.json({ ok: true }) }

  let pause = (s.wa_pause as WaPause) ?? null
  for (const ev of parseWaHook(body)) {
    try {
      // Only events about this salon's own number.
      if (ev.type !== 'quality' && ev.phoneNumberId && s.meta_whatsapp_phone_number_id && ev.phoneNumberId !== s.meta_whatsapp_phone_number_id) continue

      if (ev.type === 'status') {
        const { data: msg } = await db.from('wa_messages').select('id, status, client_id')
          .eq('business_id', businessId).eq('wamid', ev.wamid).maybeSingle()
        if (!msg) continue
        const status = nextStatus(msg.status as string, ev.status)
        if (status !== msg.status) {
          await db.from('wa_messages').update({
            status, updated_at: new Date().toISOString(),
            ...(status === 'failed' ? { error_code: ev.errorCode, error: (ev.errorTitle ?? '').slice(0, 300), cost_usd: 0 } : {}),
          }).eq('id', msg.id)
        }
        if (!msg.client_id) continue
        if (status === 'delivered' || status === 'read') {
          // A delivered message proves the number works on WhatsApp.
          await db.from('clients').update({ wa_status: 'ok', wa_status_at: new Date().toISOString() })
            .eq('id', msg.client_id).eq('business_id', businessId).or('wa_status.is.null,wa_status.eq.unreachable')
        } else if (status === 'failed') {
          await applyClientError(db, businessId, msg.client_id as string, ev.errorCode)
        }
        continue
      }

      if (ev.type === 'message') {
        const key = normalizePhone(ev.from)
        const { data: client } = key
          ? await db.from('clients').select('id, name').eq('business_id', businessId).eq('phone_key', key).order('created_at').limit(1).maybeSingle()
          : { data: null }
        if (isStopText(ev.text)) {
          if (client) await db.from('clients').update({ wa_stopped_at: new Date().toISOString(), wa_marketing: false }).eq('id', client.id).eq('business_id', businessId)
          continue
        }
        if (isStartText(ev.text)) {
          if (client) await db.from('clients').update({ wa_stopped_at: null, wa_marketing: true }).eq('id', client.id).eq('business_id', businessId)
          continue
        }
        // A real answer ("je serai en retard"): the owner's phone is told, since an API number has no chat app.
        const who = client?.name?.trim() || ev.name?.trim() || `+${ev.from}`
        const text = ev.text.trim()
        if (text) {
          await sendPushToBusiness(businessId, {
            title: `WhatsApp · ${who}`.slice(0, 80),
            body: text.slice(0, 180),
            url: `https://wa.me/${ev.from}`,
            tag: `wa-in-${ev.from}`,
          }, { ownerOnly: true })
        }
        continue
      }

      if (ev.type === 'quality') {
        const next = escalatePause(pause, pauseForQualityEvent(ev.event))
        if (next !== pause) {
          pause = next
          await db.from('businesses').update({ wa_pause: next, wa_pause_reason: `meta_${ev.event.toLowerCase()}`, wa_paused_at: new Date().toISOString() }).eq('id', businessId)
          await sendPushToBusiness(businessId, {
            title: 'WhatsApp : envois mis en pause',
            body: next === 'all' ? 'Meta a baissé la qualité du numéro. Seuls les messages importants partent.' : 'Meta signale votre numéro. Le marketing est arrêté.',
            url: '/settings?tab=notifications',
            tag: 'wa-pause',
          }, { ownerOnly: true })
        }
      }
    } catch (e) {
      console.error('[wa-hook] event:', businessId, e instanceof Error ? e.message : e)
    }
  }
  return NextResponse.json({ ok: true })
}
