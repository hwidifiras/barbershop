'use client'

// Owner's "Encaisser" sheet (docs/barbershop-mode/SPEC.md 4.37), opened from Aujourd'hui and the Agenda instead of
// the full Caisse page. One visit, its client already known: lines, total, montant reçu, Encaisser / Tout en kridi.
// Owner tools: "Changer la prestation" (started visits only) and a discount. Every amount is decided on the server.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { X } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import { addOnServices, includedIdsOf, previewSelection, startingServices, toggleAddOn, type CartService } from '@/lib/barbershop-cart'
import { planCharge } from '@/lib/barbershop-charge'
import { chargeAsOwner, loadCharge, type ChargeData } from '@/app/(dashboard)/dashboard/charge-actions'

const C = fr.charge
const field = 'mt-1 w-full min-h-[48px] border border-gray-300 rounded-lg px-3 text-base bg-white'
const caption = 'text-xs font-semibold text-gray-500'

export function ChargeSheet({ appointmentId, money, timeOf, onClose, onPaid }: {
  appointmentId: string
  money: (n: number) => string
  timeOf: (iso: string) => string
  onClose: () => void
  /** Called after a successful sale with the confirmation text to show. */
  onPaid: (message: string) => void
}) {
  const [data, setData] = useState<ChargeData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [received, setReceived] = useState('')
  const [discount, setDiscount] = useState('')
  const [showDiscount, setShowDiscount] = useState(false)
  const [changing, setChanging] = useState(false)
  const [mainId, setMainId] = useState('')
  const [extras, setExtras] = useState<string[]>([])
  const [forgive, setForgive] = useState(false)

  useEffect(() => {
    let live = true
    void loadCharge(appointmentId).then((r) => {
      if (!live) return
      if (r.ok) setData(r.data)
      else setError(C.errors[r.error])
    })
    return () => { live = false }
  }, [appointmentId])

  const cart: CartService[] = useMemo(
    () => (data?.services ?? []).map((s) => ({ ...s, bookable_online: true, is_active: true })),
    [data],
  )
  const main = cart.find((s) => s.id === mainId) ?? null
  const blocked = includedIdsOf({ service: main, offer: null, services: cart })
  const preview = changing && main ? previewSelection({ service: main, extras: extras.map((id) => cart.find((s) => s.id === id)).filter((s): s is CartService => !!s), offer: null, services: cart }) : null

  const total = preview ? preview.totalPrice : data?.total ?? 0
  const canKridi = !!data?.client
  const money0 = { total, discount: showDiscount ? discount : '', received, allKridi: false, canKridi: true }
  // Sme77 is offered only when a typed amount is below what is due (empty box = paid in full).
  const short = (() => { const b = planCharge(money0); return b.ok && b.kridi > 0 })()
  const sme77 = forgive && short
  const plan = planCharge({ ...money0, forgive: sme77 })

  function startChange() {
    if (!data) return
    const booked = data.lines.map((l) => l.service_id).filter((x): x is string => !!x)
    const first = cart.find((s) => s.id === (data.serviceId ?? booked[0]))
    const start = first && startingServices(cart).some((s) => s.id === first.id) ? first.id : startingServices(cart)[0]?.id ?? ''
    const startSvc = cart.find((s) => s.id === start)
    setMainId(start)
    // A supplement booked alone (e.g. Barbe) is the main choice, not an extra; extras only on a main service.
    setExtras(startSvc?.kind === 'main' ? booked.filter((id) => id !== start && cart.find((s) => s.id === id)?.kind === 'supplement') : [])
    setChanging(true)
  }

  async function submit(allKridi: boolean) {
    if (!data || busy) return
    setBusy(true); setError(null)
    const r = await chargeAsOwner({
      id: data.id, received: allKridi ? '' : received, discount: showDiscount ? discount : '', allKridi,
      forgive: !allKridi && sme77,
      ...(changing && main ? { change: { serviceId: main.id, extras } } : {}),
    })
    setBusy(false)
    if (!r.ok) { setError(C.errors[r.error]); return }
    onPaid(
      r.forgiven > 0 && r.received === 0 ? fmt(C.doneOffered, { forgiven: money(r.forgiven) })
        : r.forgiven > 0 ? fmt(C.doneForgiven, { amount: money(r.received), forgiven: money(r.forgiven) })
          : r.kridi > 0 && r.received === 0 ? fmt(C.doneAllKridi, { kridi: money(r.kridi) })
            : r.kridi > 0 ? fmt(C.doneKridi, { amount: money(r.received), kridi: money(r.kridi) })
              : fmt(C.done, { amount: money(r.received) }),
    )
  }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={C.title}>
      <div className="absolute inset-0 bg-black/60" onClick={() => !busy && onClose()} />
      <div className="absolute bottom-0 inset-x-0 mx-auto max-w-lg bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-h-[92dvh] overflow-y-auto space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">{C.title}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label={C.cancel} className="p-2 -mr-2 text-gray-500"><X className="w-5 h-5" /></button>
        </div>

        {!data && !error && <p className="text-sm text-gray-500 py-6 text-center">{C.loading}</p>}

        {data && (
          <>
            {/* Who and when: already known, nothing to search. */}
            <div className="rounded-xl bg-gray-50 px-3 py-2">
              <div className="text-base font-semibold text-gray-900">
                {data.client ? data.client.name : C.walkIn}
                {data.client?.phone && <span className="font-normal text-gray-500"> · {data.client.phone}</span>}
              </div>
              <div className="text-xs text-gray-500">
                {timeOf(data.startsAt)}{data.barber ? ` · ${fmt(C.by, { name: data.barber })}` : ''}
              </div>
              {data.owes > 0 && <div className="mt-1 text-xs font-semibold text-orange-700">{fmt(C.owes, { amount: money(data.owes) })}</div>}
            </div>

            {/* What is charged. */}
            {!changing ? (
              <ul className="divide-y divide-gray-100" data-testid="charge-lines">
                {data.lines.map((l, i) => (
                  <li key={`${l.service_id ?? 'x'}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="text-gray-900">{l.name}</span>
                    <span className="tabular-nums text-gray-700">{money(l.price)}</span>
                  </li>
                ))}
                {data.offerDiscount > 0 && (
                  <li className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="text-gray-600">{C.offer}</span>
                    <span className="tabular-nums text-gray-600">−{money(data.offerDiscount)}</span>
                  </li>
                )}
              </ul>
            ) : (
              <div className="space-y-2 rounded-xl border border-gray-200 p-3">
                <p className="text-xs text-gray-500">{C.changeHint}</p>
                <label className="block"><span className={caption}>{C.mainService}</span>
                  <select value={mainId} onChange={(e) => { setMainId(e.target.value); setExtras([]) }} className={field}>
                    {startingServices(cart).map((s) => <option key={s.id} value={s.id}>{s.name} · {money(s.price)}</option>)}
                  </select>
                </label>
                {main?.kind === 'main' && addOnServices(cart).length > 0 && (
                  <div>
                    <span className={caption}>{C.extras}</span>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {addOnServices(cart).map((s) => {
                        const on = extras.includes(s.id)
                        const inc = blocked.has(s.id)
                        return (
                          <button key={s.id} type="button" aria-pressed={on} disabled={inc}
                            onClick={() => setExtras((cur) => toggleAddOn(cur, s.id, cart, blocked))}
                            className={`min-h-[44px] px-3 rounded-full border text-sm ${on ? 'bg-[#0e0e0f] text-white border-[#0e0e0f]' : 'bg-white text-gray-800 border-gray-300'} disabled:opacity-50`}>
                            {s.name} {inc ? `(${C.included})` : `+${money(s.price)}`}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
                <button type="button" onClick={() => setChanging(false)} className="text-sm text-gray-600 underline min-h-[44px]">{C.changeCancel}</button>
              </div>
            )}

            <div className="flex flex-wrap gap-x-4">
              {!changing && data.canChange && cart.length > 0 && (
                <button type="button" onClick={startChange} className="text-sm font-medium text-gray-700 underline min-h-[44px]">{C.change}</button>
              )}
              {!showDiscount && (
                <button type="button" onClick={() => setShowDiscount(true)} className="text-sm font-medium text-gray-700 underline min-h-[44px]">{C.discountAdd}</button>
              )}
            </div>

            {showDiscount && (
              <label className="block"><span className={caption}>{C.discount}</span>
                <input inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" className={field} />
              </label>
            )}

            <div className="flex items-baseline justify-between border-t border-gray-200 pt-3">
              <span className="text-sm text-gray-600">{C.total}</span>
              <span className="text-2xl font-bold tabular-nums text-gray-900">{money(plan.ok ? plan.due : total)}</span>
            </div>

            <label className="block"><span className={caption}>{C.received}</span>
              <input inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)}
                placeholder={String(plan.ok ? plan.due : total)} className={field} />
            </label>
            {plan.ok && plan.kridi > 0 && (
              <p className={`text-sm font-semibold ${canKridi ? 'text-orange-600' : 'text-red-600'}`}>
                {canKridi ? fmt(C.rest, { amount: money(plan.kridi) }) : C.noKridi}
              </p>
            )}
            {plan.ok && plan.forgiven > 0 && (
              <p className="text-sm font-semibold text-gray-600" data-testid="charge-forgiven">{fmt(C.forgiven, { amount: money(plan.forgiven) })}</p>
            )}
            {short && (
              <label className="flex items-center gap-3 min-h-[44px] rounded-xl border border-gray-200 px-3 py-2 cursor-pointer">
                <input type="checkbox" checked={forgive} onChange={(e) => setForgive(e.target.checked)} className="h-5 w-5 accent-[#0e0e0f]" />
                <span className="leading-tight">
                  <span className="block text-sm font-bold text-gray-900">{C.forgive}</span>
                  <span className="block text-xs text-gray-500">{C.forgiveHint}</span>
                </span>
              </label>
            )}
            {!plan.ok && <p className="text-sm text-red-600">{C.errors[plan.error]}</p>}

            <button type="button" disabled={busy || !plan.ok || (plan.kridi > 0 && !canKridi) || (changing && !main)} onClick={() => void submit(false)}
              className="w-full min-h-[52px] rounded-xl bg-[#0e0e0f] text-white text-base font-bold disabled:opacity-40">
              {plan.ok && plan.due === 0 ? C.payFree
                : plan.ok && plan.forgiven > 0 && plan.received === 0 ? C.payOffered
                  : fmt(C.pay, { amount: money(plan.ok ? plan.received : total) })}
            </button>
            {canKridi && plan.ok && plan.due > 0 && !sme77 && (
              <button type="button" disabled={busy || (changing && !main)} onClick={() => void submit(true)}
                className="w-full min-h-[48px] rounded-xl border border-orange-300 text-orange-700 text-base font-semibold disabled:opacity-40">
                {C.allKridi}
              </button>
            )}
            {data.productsOn && (
              <Link href={`/pos?bookingId=${data.id}`} className="block text-center text-sm text-gray-600 underline min-h-[44px] leading-[44px]">{C.fullCaisse}</Link>
            )}
          </>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="button" onClick={onClose} disabled={busy} className="w-full min-h-[44px] text-sm text-gray-600">{C.cancel}</button>
      </div>
    </div>
  )
}
