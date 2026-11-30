// Server reads shared by the loyal-client screens (SPEC 4.22).
import type { createClient } from '@/lib/supabase/server'
import { localYmd } from '@/lib/barbershop-today'

type Db = Awaited<ReturnType<typeof createClient>>

export async function loadRhythmOptions(db: Db, businessId: string, timezone: string) {
  const [barbers, services] = await Promise.all([
    db.from('employees').select('id, name').eq('business_id', businessId).eq('is_active', true).order('name'),
    db.from('services').select('id, name, price, duration_min, kind, bookable_alone, includes, exclusive_group').eq('business_id', businessId).eq('is_active', true).order('name'),
  ])
  return {
    today: localYmd(new Date(), timezone),
    barbers: barbers.data ?? [],
    services: (services.data ?? []).map((s) => ({ ...s, price: Number(s.price), kind: s.kind ?? 'main', bookable_alone: !!s.bookable_alone, includes: s.includes ?? [] })),
  }
}
