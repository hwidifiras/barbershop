'use server'

// "Non encaissés" page (docs/barbershop-mode/SPEC.md 4.38): closing a past visit nobody marked ("Pas clôturés") as
// Absent or Annulé, and undoing that. Owner only, his own shop, his own session (RLS applies) and every query still
// filtered by his shop. Only visits whose time is over: a visit still to come is handled on Aujourd'hui / the Agenda
// (and cancelling it there may tell the client; an old one never does: lib/barbershop-wa-run.ts only tells about
// visits still to come).

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import { isBarbershopMode } from '@/lib/vertical'

export type CloseResult = { ok: true } | { ok: false; error: 'not_allowed' | 'changed' | 'taken' | 'failed' }

const Close = z.object({ id: z.string().uuid(), to: z.enum(['no_show', 'cancelled']) })
const Reopen = z.object({ id: z.string().uuid(), back: z.enum(['pending', 'confirmed']) })

async function owner() {
  const user = await getAuthUser()
  if (!user) return null
  const business = await getBusinessForOwner(user.id)
  if (!business || !isBarbershopMode(business)) return null
  return business
}

function done() {
  revalidatePath('/non-encaisses')
  revalidatePath('/dashboard')
}

/** Absent / Annuler on a past visit still open (pending / confirmed). */
export async function closeOldVisit(input: unknown): Promise<CloseResult> {
  const business = await owner()
  const p = Close.safeParse(input)
  if (!business || !p.success) return { ok: false, error: 'not_allowed' }
  const db = await createClient()
  const { data: v } = await db.from('appointments').select('id, status, ends_at, move_state')
    .eq('id', p.data.id).eq('business_id', business.id).maybeSingle()
  if (!v || Date.parse(v.ends_at) > Date.now() || v.move_state === 'requested') return { ok: false, error: 'not_allowed' }
  if (!['pending', 'confirmed'].includes(v.status)) return { ok: false, error: 'changed' }
  // The status filter makes it all-or-nothing against a tap elsewhere at the same moment.
  const { data, error } = await db.from('appointments').update({ status: p.data.to })
    .eq('id', v.id).eq('business_id', business.id).in('status', ['pending', 'confirmed']).select('id')
  if (error) return { ok: false, error: 'failed' }
  if (!data?.length) return { ok: false, error: 'changed' }
  done()
  return { ok: true }
}

/** "Annuler" on the banner: puts the visit back as it was (only right after closing it here). */
export async function reopenOldVisit(input: unknown): Promise<CloseResult> {
  const business = await owner()
  const p = Reopen.safeParse(input)
  if (!business || !p.success) return { ok: false, error: 'not_allowed' }
  const db = await createClient()
  const { data: v } = await db.from('appointments').select('id, status, ends_at')
    .eq('id', p.data.id).eq('business_id', business.id).maybeSingle()
  if (!v || Date.parse(v.ends_at) > Date.now()) return { ok: false, error: 'not_allowed' }
  if (!['no_show', 'cancelled'].includes(v.status)) return { ok: false, error: 'changed' }
  const { data, error } = await db.from('appointments').update({ status: p.data.back })
    .eq('id', v.id).eq('business_id', business.id).in('status', ['no_show', 'cancelled']).select('id')
  // Someone else took that time meanwhile (one booking per barber and time).
  if (error) return { ok: false, error: error.message?.includes('slot_already_booked') ? 'taken' : 'failed' }
  if (!data?.length) return { ok: false, error: 'changed' }
  done()
  return { ok: true }
}
