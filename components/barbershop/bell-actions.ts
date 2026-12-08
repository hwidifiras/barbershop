'use server'

// Header bell list (docs/barbershop-mode/SPEC.md 4.35). Server only: the shop and the person are resolved here
// from the session, never taken from the browser. The state of each event is read live from its appointment.

import { createServiceClient } from '@/lib/supabase/service'
import { currentShopPerson, notifCenterOn } from '@/lib/shop-events'
import { canSee, eventStatus, withMoves, EVENT_DAYS, EVENT_KINDS, EVENT_LIMIT, type DoneCode, type EventAppt, type EventKind } from '@/lib/barbershop-events'

export interface BellItem {
  id: string
  kind: EventKind
  title: string
  body: string
  createdAt: string
  tag: string
  state: 'todo' | 'done' | 'info'
  done: DoneCode | null
  unread: boolean
}

export type BellData = { enabled: false } | { enabled: true; items: BellItem[]; unread: number }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function loadBell(): Promise<BellData> {
  const me = await currentShopPerson()
  if (!me) return { enabled: false }
  const db = createServiceClient()
  if (!(await notifCenterOn(db, me.businessId))) return { enabled: false }
  try {
    const since = new Date(Date.now() - EVENT_DAYS * 24 * 3600_000).toISOString()
    // A little more than shown, since a barber does not see every event of the shop.
    const { data: rows, error } = await db.from('shop_events')
      .select('id, kind, appointment_id, employee_ids, owner_only, tag, title, body, created_at')
      .eq('business_id', me.businessId).gte('created_at', since)
      .order('created_at', { ascending: false }).limit(EVENT_LIMIT * 4)
    if (error) throw new Error(error.message)
    const mine = (rows ?? [])
      .filter((r) => (EVENT_KINDS as readonly string[]).includes(r.kind))
      .filter((r) => canSee({ employee_ids: r.employee_ids ?? [], owner_only: r.owner_only }, me.person))
      .slice(0, EVENT_LIMIT)
    if (mine.length === 0) return { enabled: true, items: [], unread: 0 }

    const apptIds = [...new Set(mine.map((r) => r.appointment_id).filter((x): x is string => !!x))]
    const [{ data: appts }, { data: moves }, { data: reads }] = await Promise.all([
      apptIds.length
        ? db.from('appointments').select('id, status, starts_at, ends_at, move_state, move_of').eq('business_id', me.businessId).in('id', apptIds)
        : Promise.resolve({ data: [] as EventAppt[] }),
      apptIds.length
        ? db.from('appointments').select('move_of, starts_at, move_state').eq('business_id', me.businessId).in('move_of', apptIds)
        : Promise.resolve({ data: [] as { move_of: string | null; starts_at: string; move_state: string | null }[] }),
      db.from('shop_event_reads').select('event_id').eq('user_id', me.userId).in('event_id', mine.map((r) => r.id)),
    ])
    const byId = new Map(withMoves((appts ?? []) as EventAppt[], moves ?? []).map((a) => [a.id, a]))
    const seen = new Set((reads ?? []).map((r) => r.event_id))
    const now = Date.now()
    const items: BellItem[] = mine.map((r) => {
      const st = eventStatus(r.kind as EventKind, r.appointment_id ? byId.get(r.appointment_id) ?? null : null, now)
      return {
        id: r.id, kind: r.kind as EventKind, title: r.title, body: r.body, createdAt: r.created_at, tag: r.tag,
        state: st.state, done: st.state === 'done' ? st.code : null, unread: !seen.has(r.id),
      }
    })
    return { enabled: true, items, unread: items.filter((i) => i.unread).length }
  } catch (e) {
    console.error('[bell] load:', e instanceof Error ? e.message : e)
    return { enabled: true, items: [], unread: 0 }
  }
}

/** Marks these events as seen by this person (opening the bell). Only events of their shop meant for them. */
export async function markBellRead(ids: string[]): Promise<{ ok: boolean }> {
  const clean = [...new Set(ids)].filter((i) => UUID.test(i)).slice(0, EVENT_LIMIT * 2)
  if (clean.length === 0) return { ok: true }
  const me = await currentShopPerson()
  if (!me) return { ok: false }
  const db = createServiceClient()
  const { data: rows } = await db.from('shop_events').select('id, employee_ids, owner_only')
    .eq('business_id', me.businessId).in('id', clean)
  const allowed = (rows ?? []).filter((r) => canSee({ employee_ids: r.employee_ids ?? [], owner_only: r.owner_only }, me.person))
  if (allowed.length === 0) return { ok: true }
  const { error } = await db.from('shop_event_reads')
    .upsert(allowed.map((r) => ({ event_id: r.id, user_id: me.userId })), { onConflict: 'event_id,user_id', ignoreDuplicates: true })
  return { ok: !error }
}
