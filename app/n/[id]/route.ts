// A tapped notification (phone or header bell), docs/barbershop-mode/SPEC.md 4.35.
// Checks who is signed in, that the event belongs to their shop and is meant for them, marks it seen, then
// sends them where it makes sense RIGHT NOW: the action screen only while there is still something to do,
// otherwise the day of the visit with a short "déjà traité" note. Never an error page for a handled event.

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { currentShopPerson } from '@/lib/shop-events'
import { canSee, eventStatus, eventTarget, withMoves, EVENT_KINDS, type EventAppt, type EventKind } from '@/lib/barbershop-events'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const to = (path: string) => NextResponse.redirect(new URL(path, req.nextUrl.origin))

  const me = await currentShopPerson()
  if (!me) return to(`/login?redirectTo=${encodeURIComponent(`/n/${id}`)}`)
  const home = me.person.role === 'owner' ? '/dashboard' : '/moi'
  if (!UUID.test(id)) return to(home)

  try {
    const db = createServiceClient()
    // Filtered by the shop the server resolved for this person: an id from another shop finds nothing.
    const { data: ev } = await db.from('shop_events')
      .select('id, kind, appointment_id, employee_ids, owner_only, created_at')
      .eq('id', id).eq('business_id', me.businessId).maybeSingle()
    if (!ev || !(EVENT_KINDS as readonly string[]).includes(ev.kind)) return to(home)
    const kind = ev.kind as EventKind
    if (!canSee({ employee_ids: ev.employee_ids ?? [], owner_only: ev.owner_only }, me.person)) return to(home)

    await db.from('shop_event_reads').upsert({ event_id: ev.id, user_id: me.userId }, { onConflict: 'event_id,user_id', ignoreDuplicates: true })

    let appt: EventAppt | null = null
    if (ev.appointment_id) {
      const [{ data }, { data: moves }] = await Promise.all([
        db.from('appointments').select('id, status, starts_at, ends_at, move_state, move_of')
          .eq('id', ev.appointment_id).eq('business_id', me.businessId).maybeSingle(),
        db.from('appointments').select('move_of, starts_at, move_state')
          .eq('move_of', ev.appointment_id).eq('business_id', me.businessId),
      ])
      appt = data ? withMoves([data as EventAppt], moves ?? [])[0] : null
    }
    const now = new Date()
    return to(eventTarget(kind, eventStatus(kind, appt, now.getTime()), appt, me.person, me.timezone, now))
  } catch (e) {
    console.error('[n] open event:', e instanceof Error ? e.message : e)
    return to(home)
  }
}
