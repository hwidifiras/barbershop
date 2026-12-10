'use client'

// "Non encaissés" page, the list (docs/barbershop-mode/SPEC.md 4.38). Encaisser opens the owner's Encaisser sheet
// (paid, part kridi, Tout en kridi, Sme77, offert: SPEC 4.37). "Pas clôturés" also offers Absent / Annuler, with a
// way back on the banner. A handled line leaves the list at once; the server list is reloaded behind it.

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Check, X } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { ChargeSheet } from '@/components/barbershop/charge-sheet'
import { fr, fmt } from '@/lib/barbershop-fr'
import { formatCurrency, formatInBusinessTimezone } from '@/lib/utils'
import { groupByDay, unpaidTotal } from '@/lib/barbershop-unpaid'
import { closeOldVisit, reopenOldVisit } from './actions'

const U = fr.unpaid

export interface UnpaidVisit {
  id: string
  startsAt: string
  status: string
  price: number | null
  client: string | null
  service: string | null
  barber: string | null
}

export function UnpaidView({ timezone, currency, days, done, open, failed, capped }: {
  timezone: string
  currency: string
  days: number
  done: UnpaidVisit[]
  open: UnpaidVisit[]
  failed: boolean
  capped: boolean
}) {
  const router = useRouter()
  const money = (n: number) => formatCurrency(n, currency, 'fr-FR')
  const timeOf = (iso: string) => formatInBusinessTimezone(iso, timezone, 'time', 'fr')
  const dayLabel = (iso: string) => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: timezone }).format(new Date(iso))

  const [gone, setGone] = useState<Set<string>>(new Set())
  const [chargeId, setChargeId] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [undo, setUndo] = useState<{ id: string; back: 'pending' | 'confirmed'; text: string } | null>(null)
  const [error, setError] = useState<string | null>(failed ? U.loadError : null)

  const doneLeft = useMemo(() => done.filter((v) => !gone.has(v.id)), [done, gone])
  const openLeft = useMemo(() => open.filter((v) => !gone.has(v.id)), [open, gone])
  const all = unpaidTotal([...doneLeft, ...openLeft])
  const sum = (l: UnpaidVisit[]) => { const t = unpaidTotal(l); return fmt(U.summary, { n: t.count, amount: money(t.amount) }) }

  const hide = (id: string) => setGone((s) => new Set(s).add(id))
  const show = (id: string) => setGone((s) => { const n = new Set(s); n.delete(id); return n })

  async function close(v: UnpaidVisit, to: 'no_show' | 'cancelled') {
    if (busy) return
    setBusy(v.id); setError(null); setNote(null)
    const r = await closeOldVisit({ id: v.id, to })
    setBusy(null)
    if (!r.ok) { setError(U.errors[r.error]); if (r.error === 'changed') router.refresh(); return }
    hide(v.id)
    const name = v.client ?? U.walkIn
    setUndo({ id: v.id, back: v.status === 'pending' ? 'pending' : 'confirmed', text: fmt(to === 'no_show' ? U.markedAbsent : U.markedCancelled, { name }) })
    router.refresh()
  }

  async function reopen() {
    if (!undo || busy) return
    const u = undo
    setBusy(u.id); setError(null)
    const r = await reopenOldVisit({ id: u.id, back: u.back })
    setBusy(null)
    setUndo(null)
    if (!r.ok) { setError(U.errors[r.error]); return }
    show(u.id)
    router.refresh()
  }

  function row(v: UnpaidVisit, withClose: boolean) {
    return (
      <li key={v.id} className="rounded-xl bg-white border border-gray-200 p-3" data-testid="unpaid-row">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-gray-900 truncate">
              <span className="tabular-nums text-gray-500 font-medium">{timeOf(v.startsAt)}</span> · {v.client ?? U.walkIn}
            </div>
            <div className="text-xs text-gray-500 truncate">{[v.service, v.barber].filter(Boolean).join(' · ')}</div>
          </div>
          {v.price != null && <div className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">{money(v.price)}</div>}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy === v.id} onClick={() => { setError(null); setNote(null); setChargeId(v.id) }}
            className="min-h-[44px] px-4 rounded-lg bg-[#0e0e0f] text-white text-sm font-semibold disabled:opacity-40">{U.charge}</button>
          {withClose && (
            <>
              <button type="button" disabled={busy === v.id} onClick={() => void close(v, 'no_show')}
                className="min-h-[44px] px-4 rounded-lg border border-gray-300 text-sm text-gray-700 disabled:opacity-40">{U.noShow}</button>
              <button type="button" disabled={busy === v.id} onClick={() => void close(v, 'cancelled')}
                className="min-h-[44px] px-4 rounded-lg text-sm text-red-600 disabled:opacity-40">{U.cancel}</button>
            </>
          )}
        </div>
      </li>
    )
  }

  function section(title: string, hint: string, list: UnpaidVisit[], withClose: boolean, testId: string) {
    if (list.length === 0) return null
    return (
      <section className="space-y-3" data-testid={testId}>
        <div>
          <h2 className="text-base font-bold text-gray-900">{title} <span className="font-normal text-gray-500">· {sum(list)}</span></h2>
          <p className="text-xs text-gray-500">{hint}</p>
        </div>
        {groupByDay(list.map((v) => ({ ...v, starts_at: v.startsAt })), timezone).map((g) => (
          <div key={g.ymd} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{dayLabel(g.rows[0].startsAt)}</h3>
            <ul className="space-y-2">{g.rows.map((v) => row(v, withClose))}</ul>
          </div>
        ))}
      </section>
    )
  }

  return (
    <>
      <Header title={U.title} />
      <div className="p-4 space-y-5 max-w-2xl w-full mx-auto">
        <div className={`rounded-xl p-3 ${all.count > 0 ? 'border-2 border-orange-300 bg-orange-50' : 'border border-green-200 bg-green-50'}`}>
          {all.count > 0
            ? <div className="text-lg font-bold text-orange-900" data-testid="unpaid-total">{fmt(U.summary, { n: all.count, amount: money(all.amount) })}</div>
            : <div className="text-sm font-semibold text-green-800">{U.allDone}</div>}
          <p className="mt-1 text-xs text-gray-600">
            {days === 1 ? U.boxHintOne : fmt(U.boxHint, { n: days })}{' '}
            <Link href="/settings?tab=general" className="underline">{U.settingLink}</Link>
          </p>
        </div>

        {note && (
          <div role="status" className="flex items-center gap-3 rounded-lg bg-[#0e0e0f] text-white px-3 py-2">
            <Check className="w-4 h-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 text-sm">{note}</span>
            <button type="button" onClick={() => setNote(null)} aria-label={fr.charge.cancel} className="shrink-0 p-2 -mr-2"><X className="w-4 h-4" /></button>
          </div>
        )}
        {undo && (
          <div role="status" className="flex items-center gap-3 rounded-lg bg-[#0e0e0f] text-white px-3 py-2">
            <span className="min-w-0 flex-1 text-sm">{undo.text}</span>
            <button type="button" disabled={busy === undo.id} onClick={() => void reopen()} className="shrink-0 min-h-[40px] px-3 rounded-md bg-white text-[#111] text-sm font-bold">{U.undo}</button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        {section(U.doneTitle, U.doneHint, doneLeft, false, 'unpaid-done')}
        {section(U.openTitle, U.openHint, openLeft, true, 'unpaid-open')}
        {capped && <p className="text-xs text-gray-500">{U.capped}</p>}
      </div>

      {chargeId && (
        <ChargeSheet appointmentId={chargeId} money={money}
          timeOf={(iso) => `${formatInBusinessTimezone(iso, timezone, 'date', 'fr')} · ${timeOf(iso)}`}
          onClose={() => setChargeId(null)}
          onPaid={(m) => { hide(chargeId); setChargeId(null); setUndo(null); setNote(m); router.refresh() }} />
      )}
    </>
  )
}
