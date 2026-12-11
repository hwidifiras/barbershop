'use server'

// SPEC 4.43: remember that a confirmation or reminder was opened in WhatsApp, for the owner AND barber logins.
// notification_log is server-only: the appointment is checked against the caller's own shop (owner) or the
// barber's own visits (barber login) before anything is written.

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getBarberActor } from '@/lib/barber-actor'
import { REMINDER_CHANNEL, REMINDER_TYPE, reminderRef } from '@/lib/barbershop-reminders'
import { CONFIRM_TYPE } from '@/lib/barbershop-wa-manual'

async function callerAppointment(appointmentId: string) {
  if (typeof appointmentId !== 'string' || !/^[0-9a-f-]{36}$/i.test(appointmentId)) return null
  const db = createServiceClient()
  const actor = await getBarberActor()
  if (actor === 'blocked') return null
  if (actor !== 'none') {
    const { data } = await db.from('appointments').select('id, starts_at, business_id')
      .eq('id', appointmentId).eq('business_id', actor.business.id).eq('employee_id', actor.employeeId).maybeSingle()
    return data
  }
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: business } = await supabase.from('businesses').select('id').eq('owner_id', user.id)
    .order('created_at', { ascending: true }).limit(1).maybeSingle()
  if (!business) return null
  const { data } = await db.from('appointments').select('id, starts_at, business_id')
    .eq('id', appointmentId).eq('business_id', business.id).maybeSingle()
  return data
}

export async function markWaSent(appointmentId: string, kind: 'confirm' | 'reminder'): Promise<{ ok: boolean }> {
  if (kind !== 'confirm' && kind !== 'reminder') return { ok: false }
  const appt = await callerAppointment(appointmentId)
  if (!appt) return { ok: false }
  const { error } = await createServiceClient().from('notification_log').insert({
    business_id: appt.business_id,
    // A reminder is per time (a moved visit needs a new one); a confirmation once per visit.
    ref_id: kind === 'reminder' ? reminderRef(appt.id, appt.starts_at) : appt.id,
    type: kind === 'reminder' ? REMINDER_TYPE : CONFIRM_TYPE,
    channel: REMINDER_CHANNEL,
  })
  return { ok: !error || error.code === '23505' } // 23505: already marked
}
