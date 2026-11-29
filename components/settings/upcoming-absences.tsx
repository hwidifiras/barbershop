'use client'

// Settings → Salon: the absences and closures still to come (docs/barbershop-mode/SPEC.md 4.20), with
// "Supprimer". They are added from the Agenda ("Absence"). Barbershop mode only.

import { useEffect, useMemo, useState } from 'react'
import { CalendarOff, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { shortName } from '@/lib/barbershop-name'
import { fr, fmt } from '@/lib/barbershop-fr'
import type { TimeOff } from '@/lib/barbershop-absence'

const X_ = fr.absence

export function UpcomingAbsences({ businessId, timezone, barbers }: { businessId: string; timezone: string; barbers: { id: string; name: string }[] }) {
  const supabase = useMemo(() => createClient(), [])
  const [rows, setRows] = useState<TimeOff[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    supabase.from('time_off').select('id, employee_id, starts_at, ends_at, note')
      .eq('business_id', businessId).gt('ends_at', new Date().toISOString()).order('starts_at').limit(50)
      .then(({ data, error: err }) => { if (!cancelled) { setRows((data ?? []) as TimeOff[]); setError(!!err) } })
    return () => { cancelled = true }
  }, [supabase, businessId])

  async function remove(id: string) {
    if (!window.confirm(X_.deleteConfirm)) return
    const { error: err } = await supabase.from('time_off').delete().eq('id', id)
    if (err) { setError(true); return }
    setRows((r) => (r ?? []).filter((x) => x.id !== id))
  }

  const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, ...opts }).format(new Date(iso))
  const describe = (r: TimeOff) => {
    const name = r.employee_id ? barbers.find((b) => b.id === r.employee_id)?.name : null
    const who = r.employee_id ? fmt(X_.away, { name: shortName(name ?? '') }) : X_.shopClosed
    const startDay = fmtDate(r.starts_at, { weekday: 'short', day: 'numeric', month: 'short' })
    const startTime = fmtDate(r.starts_at, { hour: '2-digit', minute: '2-digit' })
    const endTime = fmtDate(r.ends_at, { hour: '2-digit', minute: '2-digit' })
    // Full days start and end at midnight; the last day is the one before the end.
    const fullDays = startTime === '00:00' && endTime === '00:00'
    const lastDay = fmtDate(new Date(Date.parse(r.ends_at) - 60_000).toISOString(), { weekday: 'short', day: 'numeric', month: 'short' })
    const when = fullDays ? (lastDay === startDay ? startDay : `${startDay} → ${lastDay}`) : `${startDay} · ${startTime}–${endTime}`
    return { who, when }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <h2 className="font-semibold text-gray-900 mb-3">{X_.upcomingTitle}</h2>
      {rows === null ? (
        <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">{X_.upcomingEmpty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => {
            const d = describe(r)
            return (
              <li key={r.id} className="flex items-center gap-3 rounded-lg bg-gray-50 px-3 py-2">
                <CalendarOff className="w-4 h-4 shrink-0 text-gray-500" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-gray-900 truncate">{d.who}</div>
                  <div className="text-xs text-gray-500 truncate capitalize">{d.when}{r.note ? ` · ${r.note}` : ''}</div>
                </div>
                <button type="button" onClick={() => void remove(r.id)} className="shrink-0 min-h-[40px] px-2 text-sm text-red-600">{X_.delete}</button>
              </li>
            )
          })}
        </ul>
      )}
      {error && <p className="text-xs text-red-600 mt-2">{fr.settings.saveError}</p>}
    </div>
  )
}
