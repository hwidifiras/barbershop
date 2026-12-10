// "Non encaissés" (docs/barbershop-mode/SPEC.md 4.38): every past visit whose money was never taken, until the owner
// handles it. "Terminé, pas encaissé" older than Aujourd'hui's "À encaisser" box (shop setting, default 2 days), and
// "Pas clôturés": visits of an earlier day still pending / confirmed. Owner only (barbers have their own /moi).

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import { isBarbershopMode } from '@/lib/vertical'
import { NOT_HELD_MOVE, unpaidDaysOf, unpaidLimits } from '@/lib/barbershop-unpaid'
import { UnpaidView, type UnpaidVisit } from './unpaid-view'

const SELECT = 'id, starts_at, ends_at, status, price, items_summary, clients(name, phone), services(name, price), employees(name)'
const LIMIT = 300
const priceOf = (v: number | string | null) => { const n = Number(v); return v == null || !Number.isFinite(n) ? null : n }

export default async function NonEncaissesPage() {
  const user = await getAuthUser()
  if (!user) redirect('/login')
  const business = await getBusinessForOwner(user.id)
  if (!business) redirect('/onboarding')
  if (!isBarbershopMode(business)) redirect('/dashboard')

  const tz = business.timezone ?? 'UTC'
  const supabase = await createClient()
  const days = await unpaidDaysOf(supabase, business.id)
  const { boxFrom, todayFrom } = unpaidLimits(Date.now(), days, tz)

  const [doneRes, openRes] = await Promise.all([
    supabase.from('appointments').select(SELECT).eq('business_id', business.id).eq('status', 'completed')
      .lt('starts_at', boxFrom).order('starts_at', { ascending: false }).limit(LIMIT),
    supabase.from('appointments').select(SELECT).eq('business_id', business.id).in('status', ['pending', 'confirmed'])
      .lt('ends_at', todayFrom).or(NOT_HELD_MOVE).order('starts_at', { ascending: false }).limit(LIMIT),
  ])

  const shape = (rows: unknown[] | null): UnpaidVisit[] => ((rows ?? []) as {
    id: string; starts_at: string; status: string; price: number | string | null; items_summary: string | null
    clients: { name: string; phone: string | null } | null; services: { name: string; price: number | string | null } | null; employees: { name: string } | null
  }[]).map((r) => ({
    // Same price as the Encaisser sheet: the visit's own, else the service's (lib/barbershop-charge.ts bookedSale).
    id: r.id, startsAt: r.starts_at, status: r.status, price: priceOf(r.price ?? r.services?.price ?? null),
    client: r.clients?.name ?? null, service: r.items_summary ?? r.services?.name ?? null, barber: r.employees?.name ?? null,
  }))

  return (
    <UnpaidView
      timezone={tz}
      currency={business.currency}
      days={days}
      done={shape(doneRes.data)}
      open={shape(openRes.data)}
      failed={!!(doneRes.error || openRes.error)}
      capped={(doneRes.data?.length ?? 0) >= LIMIT || (openRes.data?.length ?? 0) >= LIMIT}
    />
  )
}
