// Deleting a barber or a service silently removed loyal-client series and left future visits without a
// barber. This refuses the deletion while something still depends on it, and says what.
import type { createClient } from '@/lib/supabase/client'
import { fr, fmt } from '@/lib/barbershop-fr'

type Db = ReturnType<typeof createClient>

/** The message to show when it cannot be deleted, or null when it is safe. */
export async function deletionBlocker(db: Db, column: 'employee_id' | 'service_id', id: string): Promise<string | null> {
  const [visits, series] = await Promise.all([
    db.from('appointments').select('id', { count: 'exact', head: true }).eq(column, id)
      .in('status', ['pending', 'confirmed']).gt('starts_at', new Date().toISOString()),
    db.from('recurring_bookings').select('id', { count: 'exact', head: true }).eq(column, id).eq('active', true),
  ])
  if (visits.error || series.error) return fr.deletion.checkFailed
  const v = visits.count ?? 0
  const s = series.count ?? 0
  if (v === 0 && s === 0) return null
  return fmt(column === 'employee_id' ? fr.deletion.barber : fr.deletion.service, { visits: v, series: s })
}
