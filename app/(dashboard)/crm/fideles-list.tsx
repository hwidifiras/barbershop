'use client'

// Clients → "Fidèles" (docs/barbershop-mode/SPEC.md 4.22): each rhythm with its next visit, Modifier / Pause /
// Arrêter, and the dates the database could not book ("À replacer").

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Repeat } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { describeRhythm, nextOccurrence } from '@/lib/barbershop-recurring'
import { setPaused, stopRhythm } from '@/lib/barbershop-recurring-actions'
import { shortName } from '@/lib/barbershop-name'
import { fr, fmt } from '@/lib/barbershop-fr'
import { RecurringSheet, type Rhythm, type RhythmService } from '@/components/barbershop/recurring-sheet'

const R = fr.recurring

export interface RhythmRow extends Rhythm {
  paused: boolean
  clientId: string
  clientName: string
  clientPhone: string | null
  barberName: string
  nextStartsAt: string | null
  skips: { occurrence_date: string; reason: 'closed' | 'unavailable' | 'taken' }[]
}

export function FidelesList({ business, timezone, today, rows, services, barbers, editId, editFrom }: {
  business: { id: string; name: string }
  timezone: string
  today: string
  rows: RhythmRow[]
  services: RhythmService[]
  barbers: { id: string; name: string }[]
  /** Opened from the Agenda ("Changer cette date et les suivantes"). */
  editId?: string
  editFrom?: string
}) {
  const db = useMemo(() => createClient(), [])
  const router = useRouter()
  const [editing, setEditing] = useState<{ row: RhythmRow; from: string } | null>(() => {
    const row = rows.find((r) => r.id === editId)
    if (!row) return null
    return { row, from: editFrom && editFrom >= today ? editFrom : nextOccurrence(row.anchor_date, row.interval_days, today) }
  })
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState(false)

  async function run(id: string, action: () => Promise<boolean>) {
    setBusy(id); setError(false)
    if (!(await action())) setError(true)
    setBusy(null)
    router.refresh()
  }
  const ignore = (id: string, date: string) => run(id, async () =>
    !(await db.from('recurring_skips').update({ resolved: true }).eq('recurring_id', id).eq('occurrence_date', date)).error)

  const when = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const day = (ymd: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${ymd}T12:00:00Z`))
  const btn = 'min-h-[44px] rounded-lg border border-gray-300 text-sm font-semibold text-gray-800 disabled:opacity-50'

  if (rows.length === 0) return <p className="rounded-xl bg-white border border-gray-200 p-4 text-sm text-gray-600">{R.empty}</p>

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600" role="alert">{R.errorSave}</p>}
      {rows.map((r) => (
        <div key={r.id} className="rounded-xl bg-white border border-gray-200 p-3">
          <div className="flex items-center justify-between gap-2">
            <Link href={`/crm/${r.clientId}`} className="font-semibold text-gray-900 truncate">{r.clientName}</Link>
            {r.paused && <span className="shrink-0 text-xs font-semibold rounded-full px-2 py-0.5 bg-gray-200 text-gray-700">{R.paused}</span>}
          </div>
          <div className="text-sm text-gray-600 flex items-center gap-1.5"><Repeat className="w-3.5 h-3.5 shrink-0" />{describeRhythm(r.anchor_date, r.interval_days, r.start_time)} · {shortName(r.barberName)}</div>
          {!r.paused && <div className="text-xs text-gray-500">{r.nextStartsAt ? fmt(R.next, { date: when(r.nextStartsAt) }) : R.noNext}</div>}

          {r.skips.length > 0 && (
            <div className="mt-2 rounded-lg bg-orange-50 border border-orange-200 p-2 space-y-1.5">
              <div className="text-xs font-bold text-orange-800">{R.toReplace}</div>
              {r.skips.map((k) => (
                <div key={k.occurrence_date} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-gray-900">{day(k.occurrence_date)} · <span className="text-gray-500">{R.reasons[k.reason]}</span></span>
                  <Link href={`/booking?d=${k.occurrence_date}&client=${r.clientId}`} className="min-h-[36px] px-2 inline-flex items-center rounded-md bg-[#0e0e0f] text-white text-xs font-semibold">{R.book}</Link>
                  <button type="button" disabled={busy === r.id} onClick={() => void ignore(r.id, k.occurrence_date)} className="min-h-[36px] px-2 text-xs text-gray-600 underline">{R.ignore}</button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-2 grid grid-cols-3 gap-2">
            <button type="button" disabled={busy === r.id} className={btn} onClick={() => setEditing({ row: r, from: nextOccurrence(r.anchor_date, r.interval_days, today) })}>{R.edit}</button>
            <button type="button" disabled={busy === r.id} className={btn}
              onClick={() => { if (r.paused || window.confirm(R.pauseConfirm)) void run(r.id, () => setPaused(db, r.id, !r.paused, today)) }}>
              {r.paused ? R.resume : R.pause}
            </button>
            <button type="button" disabled={busy === r.id} className={`${btn} text-red-600`}
              onClick={() => { if (window.confirm(R.stopConfirm)) void run(r.id, () => stopRhythm(db, r.id, today)) }}>{R.stop}</button>
          </div>
        </div>
      ))}
      {editing && (
        <RecurringSheet business={business} client={{ id: editing.row.clientId, name: editing.row.clientName, phone: editing.row.clientPhone }}
          services={services} barbers={barbers} today={today} existing={editing.row} fromDate={editing.from}
          onClose={() => setEditing(null)} onSaved={() => router.refresh()} />
      )}
    </div>
  )
}
