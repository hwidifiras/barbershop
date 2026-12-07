// Is the "Ce client a terminé ?" pop-up on for this shop (SPEC 4.33, businesses.close_popup, migration 063)?
// Read on its own and never throws: an error (e.g. the column not created yet) means "off", so the screen that
// asks still loads normally.

import type { SupabaseClient } from '@supabase/supabase-js'

export async function closePopupOn(db: SupabaseClient, businessId: string): Promise<boolean> {
  try {
    const { data, error } = await db.from('businesses').select('close_popup').eq('id', businessId).maybeSingle()
    if (error || !data) return false
    return (data as { close_popup?: boolean | null }).close_popup === true
  } catch {
    return false
  }
}
