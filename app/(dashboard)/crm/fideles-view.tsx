// Server side of Clients → "Fidèles" (SPEC 4.22).
import { createClient } from '@/lib/supabase/server'
import { loadRhythmOptions } from '@/lib/barbershop-recurring-data'
import { localYmd } from '@/lib/barbershop-today'
import { FidelesList, type RhythmRow } from './fideles-list'

export async function FidelesView({ business, editId, editFrom }: {
  business: { id: string; name: string; timezone: string | null }; editId?: string; editFrom?: string
}) {
  const db = await createClient()
  const tz = business.timezone ?? 'UTC'
  const options = await loadRhythmOptions(db, business.id, tz)
  const [series, next, skips] = await Promise.all([
    db.from('recurring_bookings')
      .select('id, client_id, employee_id, service_id, lines, start_time, anchor_date, interval_days, horizon_weeks, ends_on, paused, clients(name, phone), employees(name)')
      .eq('business_id', business.id).eq('active', true).order('start_time'),
    db.from('appointments').select('recurring_id, starts_at').eq('business_id', business.id).not('recurring_id', 'is', null)
      .in('status', ['pending', 'confirmed']).gt('starts_at', new Date().toISOString()).order('starts_at'),
    db.from('recurring_skips').select('recurring_id, occurrence_date, reason').eq('business_id', business.id)
      .eq('resolved', false).gte('occurrence_date', options.today).order('occurrence_date'),
  ])
  // A date already booked again for that client (by any means) no longer needs replacing.
  const clientIds = (series.data ?? []).map((r) => r.client_id)
  const { data: booked } = clientIds.length && skips.data?.length
    ? await db.from('appointments').select('client_id, starts_at').eq('business_id', business.id).in('client_id', clientIds)
        .not('status', 'in', '(cancelled,no_show)').gte('starts_at', new Date(Date.parse(`${options.today}T00:00:00Z`) - 24 * 60 * 60 * 1000).toISOString())
    : { data: [] as { client_id: string | null; starts_at: string }[] }
  const bookedDays = new Set((booked ?? []).map((a) => `${a.client_id}|${localYmd(new Date(a.starts_at), tz)}`))
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v)
  const rows: RhythmRow[] = (series.data ?? []).map((r) => {
    const c = one(r.clients as unknown as { name: string; phone: string | null } | null)
    return {
      id: r.id, service_id: r.service_id, employee_id: r.employee_id, lines: (r.lines ?? []) as { service_id: string }[],
      start_time: r.start_time, anchor_date: r.anchor_date, interval_days: r.interval_days, horizon_weeks: r.horizon_weeks, ends_on: r.ends_on,
      paused: !!r.paused, clientId: r.client_id, clientName: c?.name ?? '', clientPhone: c?.phone ?? null,
      barberName: one(r.employees as unknown as { name: string } | null)?.name ?? '',
      nextStartsAt: next.data?.find((a) => a.recurring_id === r.id)?.starts_at ?? null,
      skips: (skips.data ?? []).filter((k) => k.recurring_id === r.id && !bookedDays.has(`${r.client_id}|${k.occurrence_date}`)) as RhythmRow['skips'],
    }
  })
  return (
    <FidelesList business={{ id: business.id, name: business.name }} timezone={tz} today={options.today} rows={rows}
      services={options.services} barbers={options.barbers} editId={editId} editFrom={editFrom} />
  )
}
