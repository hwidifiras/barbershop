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
