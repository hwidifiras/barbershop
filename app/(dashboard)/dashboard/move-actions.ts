'use server'

// Owner settles a move request (docs/barbershop-mode/SPEC.md 4.26).

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import { createServiceClient } from '@/lib/supabase/service'

export type MoveDecision = { ok: true } | { ok: false; error: 'not_allowed' | 'already' | 'failed' }

export async function decideMoveAsOwner(id: string, accept: boolean): Promise<MoveDecision> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'not_allowed' }
  const user = await getAuthUser()
  const business = user ? await getBusinessForOwner(user.id) : null
  if (!business) return { ok: false, error: 'not_allowed' }
  const db = createServiceClient()
  const { data: row } = await db.from('appointments').select('id').eq('id', id).eq('business_id', business.id).maybeSingle()
  if (!row) return { ok: false, error: 'not_allowed' }
  const { data, error } = await db.rpc('decide_move', { p_new_id: id, p_accept: accept, p_state: accept ? 'accepted' : 'refused' })
  revalidatePath('/dashboard'); revalidatePath('/booking')
  if (error) return { ok: false, error: 'failed' }
  return data === 'ok' ? { ok: true } : { ok: false, error: data === 'already' ? 'already' : 'failed' }
}
