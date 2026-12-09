// Notification list in the header bell (docs/barbershop-mode/SPEC.md 4.35), server side.
// notifyShop() replaces a bare sendPushToBusiness(): it writes the event, then sends the same phone
// notification. Never throws and never blocks a booking: if the table is missing (migration 064 not run)
// the phone notification still goes out exactly as before.

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { sendPushToBusiness, type PushResult } from '@/lib/push'
import type { PushPayload } from '@/lib/barbershop-push'
import { getBarberActor } from '@/lib/barber-actor'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import type { EventKind, Person } from '@/lib/barbershop-events'

/** Is the notification list available? Always on for every shop (owner's decision 2026-12-09); only off while
 *  migration 064 has not run (table missing), so the bell then stays the plain 4.34 bell.
 *  `businesses.notif_center` is no longer read (kept in the database, unused). */
export async function notifCenterOn(db: SupabaseClient, businessId: string): Promise<boolean> {
  try {
    const { error } = await db.from('shop_events').select('id', { head: true, count: 'exact' }).eq('business_id', businessId).limit(1)
    return !error
  } catch {
    return false
  }
}

export interface NotifyOpts {
  kind: EventKind
  appointmentId?: string | null
  /** Barbers to notify (each gets the push, with the owner's phones). Empty/omitted = every phone of the shop. */
  employeeIds?: (string | null | undefined)[]
  ownerOnly?: boolean
}

/** Writes the event and sends the phone notification. With the list on, a tap opens /n/<event id>. */
export async function notifyShop(businessId: string, payload: PushPayload, opts: NotifyOpts): Promise<PushResult> {
  const employeeIds = [...new Set((opts.employeeIds ?? []).filter((x): x is string => !!x))]
  let url = payload.url
  try {
    const db = createServiceClient()
    const { data, error } = await db.from('shop_events').insert({
      business_id: businessId,
      kind: opts.kind,
      appointment_id: opts.appointmentId ?? null,
      employee_ids: employeeIds,
      owner_only: opts.ownerOnly === true,
      tag: payload.tag,
      title: payload.title,
      body: payload.body,
    }).select('id').single()
    if (error) console.error('[events] record:', error.message)
    // The event was written, so the list exists: a tap goes through /n/<id> (checks the state at that moment).
    else if (data) url = `/n/${data.id}`
  } catch (e) {
    console.error('[events] record:', e instanceof Error ? e.message : e)
  }
  const p = { ...payload, url }
  if (opts.ownerOnly) return sendPushToBusiness(businessId, p, { ownerOnly: true })
  if (employeeIds.length === 0) return sendPushToBusiness(businessId, p, {})
  // Same targeting as before: one send per barber (the owner's phones get each; same tag = shown once).
  const total: PushResult = { sent: 0, failed: 0, removed: 0 }
  for (const employeeId of employeeIds) {
    const r = await sendPushToBusiness(businessId, p, { employeeId })
    total.sent += r.sent; total.failed += r.failed; total.removed += r.removed
  }
  return total
}

export interface ShopPerson {
  userId: string
  businessId: string
  timezone: string
  person: Person
}

/** The signed-in owner or barber, with their shop. Null when signed out or blocked. */
export async function currentShopPerson(): Promise<ShopPerson | null> {
  const barber = await getBarberActor()
  if (barber === 'blocked') return null
  if (barber !== 'none') {
    return {
      userId: barber.userId, businessId: barber.business.id, timezone: barber.business.timezone,
      person: { role: 'barber', employeeId: barber.employeeId, manageBookings: barber.rights.manage_bookings === true },
    }
  }
  const user = await getAuthUser()
  if (!user) return null
  const business = await getBusinessForOwner(user.id)
  if (!business) return null
  return { userId: user.id, businessId: business.id, timezone: business.timezone ?? 'UTC', person: { role: 'owner' } }
}
