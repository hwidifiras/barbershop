// Who is asking, for the barber screens (SPEC 4.24). SERVER ONLY. A barber account has no direct database
// access: everything goes through the service client AFTER this check, always filtered by the barber's
// shop and own employee id.
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { parseRights, type Rights } from '@/lib/barber-access'

export interface BarberActor {
  userId: string
  employeeId: string
  name: string
  rights: Rights
  business: { id: string; name: string; currency: string; timezone: string; slug: string; logo_url: string | null; brand_color: string | null }
}

/** 'none' = not a barber account; 'blocked' = a barber account whose access was suspended or removed. */
export const getBarberActor = cache(async (): Promise<BarberActor | 'none' | 'blocked'> => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const businessId = user?.app_metadata?.barber_of as string | undefined // writable only by the server
  if (!user || !businessId) return 'none'
  const db = createServiceClient()
  const [{ data: barber }, { data: business }] = await Promise.all([
    db.from('employees').select('id, name, is_active, access_login, access_rights').eq('business_id', businessId).eq('user_id', user.id).maybeSingle(),
    db.from('businesses').select('id, name, currency, timezone, slug, logo_url, brand_color').eq('id', businessId).maybeSingle(),
  ])
  if (!barber || !business || !barber.is_active || !barber.access_login) return 'blocked'
  const rights = parseRights(barber.access_rights)
  if (rights.suspended) return 'blocked'
  return { userId: user.id, employeeId: barber.id, name: barber.name, rights, business: { ...business, timezone: business.timezone ?? 'UTC' } }
})
