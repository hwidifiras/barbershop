// Move requests waiting for an answer (docs/barbershop-mode/SPEC.md 4.26), read on the server for the owner's
// "Aujourd'hui" page and the barber's own page. Runs with the service client: callers check who is asking.

import { createServiceClient } from '@/lib/supabase/service'

export interface MoveRequest {
  id: string
  clientName: string
  clientPhone: string | null
  summary: string | null
  oldStart: string | null
  oldBarber: string | null
  newStart: string
  newBarber: string | null
  dueAt: string | null
}

type Emp = { name: string } | { name: string }[] | null
const nameOf = (e: Emp) => (Array.isArray(e) ? e[0]?.name : e?.name) ?? null

/** Waiting requests of a shop; with `employeeId`, only those where the new or the old visit is his. */
export async function loadMoveRequests(businessId: string, employeeId?: string): Promise<MoveRequest[]> {
  const db = createServiceClient()
  const { data: rows } = await db.from('appointments')
    .select('id, starts_at, move_of, move_due_at, items_summary, employee_id, employees(name), clients(name, phone)')
    .eq('business_id', businessId).eq('move_state', 'requested').eq('status', 'pending')
    .order('move_due_at', { ascending: true }).limit(20)
  if (!rows?.length) return []
  const oldIds = rows.map((r) => r.move_of).filter((x): x is string => !!x)
  const { data: olds } = await db.from('appointments')
    .select('id, starts_at, employee_id, employees(name)').in('id', oldIds)
  const oldById = new Map((olds ?? []).map((o) => [o.id, o]))
  return rows
    .filter((r) => !employeeId || r.employee_id === employeeId || oldById.get(r.move_of ?? '')?.employee_id === employeeId)
    .map((r) => {
      const old = oldById.get(r.move_of ?? '')
      const client = (Array.isArray(r.clients) ? r.clients[0] : r.clients) as { name: string; phone: string | null } | null
      return {
        id: r.id,
        clientName: client?.name ?? '',
        clientPhone: client?.phone ?? null,
        summary: r.items_summary ?? null,
        oldStart: old?.starts_at ?? null,
        oldBarber: nameOf((old?.employees ?? null) as Emp),
        newStart: r.starts_at,
        newBarber: nameOf(r.employees as Emp),
        dueAt: r.move_due_at ?? null,
      }
    })
}

/** May this barber settle this request? (his visit, new or old) */
export async function barberMaySettle(businessId: string, employeeId: string, newId: string): Promise<boolean> {
  const list = await loadMoveRequests(businessId, employeeId)
  return list.some((r) => r.id === newId)
}

/**
 * Settle the requests whose time is up with each shop's automatic choice (called every 5 min by the cron).
 * A request whose new time has already passed is 'expired' (the old visit stays). The barbers are told.
 */
export async function settleDueMoves(notify: (businessId: string, employeeId: string | null, text: { title: string; body: string; tag: string; appointmentId: string }) => Promise<void>): Promise<number> {
  const db = createServiceClient()
  const now = new Date()
  const { data: due } = await db.from('appointments')
    .select('id, business_id, employee_id, starts_at, clients(name), businesses(move_auto_action, timezone)')
    .eq('move_state', 'requested').eq('status', 'pending')
    .lte('move_due_at', now.toISOString()).limit(50)
  let n = 0
  for (const r of due ?? []) {
    const biz = (Array.isArray(r.businesses) ? r.businesses[0] : r.businesses) as { move_auto_action: string; timezone: string | null } | null
    const expired = new Date(r.starts_at) < now
    const accept = !expired && biz?.move_auto_action !== 'refuse'
    const state = expired ? 'expired' : accept ? 'auto_accepted' : 'auto_refused'
    const { data } = await db.rpc('decide_move', { p_new_id: r.id, p_accept: accept, p_state: state })
    if (data !== 'ok') continue
    n++
    const client = (Array.isArray(r.clients) ? r.clients[0] : r.clients) as { name: string } | null
    const when = new Intl.DateTimeFormat('fr-FR', { timeZone: biz?.timezone ?? 'UTC', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(r.starts_at))
    await notify(r.business_id, r.employee_id, {
      title: accept ? 'Déplacement accepté automatiquement' : 'Déplacement refusé automatiquement',
      body: `${client?.name?.trim() || 'Un client'} · ${when}`,
      tag: `move-${r.id}`,
      appointmentId: r.id,
    })
  }
  return n
}
