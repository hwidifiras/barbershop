// Saving, pausing and stopping a loyal client's rhythm from the browser (SPEC 4.22). Row security limits
// every call to the owner's shop. Only visits still to come and still "confirmed" are ever removed:
// paid, finished, absent and cancelled visits stay as history.

import type { createClient } from '@/lib/supabase/client'

type Db = ReturnType<typeof createClient>

/** Removes the rhythm's future untouched visits and unbooked-date notes from `fromDate` on. */
export async function clearFuture(db: Db, recurringId: string, fromDate: string): Promise<boolean> {
  const a = await db.from('appointments').delete()
    .eq('recurring_id', recurringId).eq('status', 'confirmed')
    .gte('occurrence_date', fromDate).gt('starts_at', new Date().toISOString())
  const s = await db.from('recurring_skips').delete().eq('recurring_id', recurringId).gte('occurrence_date', fromDate)
  return !a.error && !s.error
}

/** Books the missing dates; returns false when the database refused. */
export async function generate(db: Db, recurringId: string): Promise<boolean> {
  const { error } = await db.rpc('generate_recurring_bookings', { p_recurring_id: recurringId })
  return !error
}

export async function setPaused(db: Db, recurringId: string, paused: boolean, today: string): Promise<boolean> {
  const { error } = await db.from('recurring_bookings').update({ paused }).eq('id', recurringId)
  if (error) return false
  return paused ? clearFuture(db, recurringId, today) : generate(db, recurringId)
}

export async function stopRhythm(db: Db, recurringId: string, today: string): Promise<boolean> {
  const { error } = await db.from('recurring_bookings').update({ active: false }).eq('id', recurringId)
  if (error) return false
  return clearFuture(db, recurringId, today)
}
