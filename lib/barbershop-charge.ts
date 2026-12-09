// Owner's "Encaisser" sheet on Aujourd'hui / Agenda (docs/barbershop-mode/SPEC.md 4.37). Pure maths, unit-tested in
// tests/unit/barbershop-charge.spec.ts. The server (app/(dashboard)/dashboard/charge-actions.ts) decides every
// amount with these functions; the sheet only previews them.

import { splitPayment } from '@/lib/kridi'

const round3 = (n: number) => Math.round(n * 1000) / 1000
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

export interface SaleLine { service_id: string | null; name: string; price: number; qty: number }

/**
 * What a booked visit costs and the lines written on the sale. The visit's own price wins (an offer or a price
 * agreed at booking); its lines are kept when they add up to it, otherwise one combined line at that price.
 * Same rule as the barber's pay sheet (app/moi/actions.ts chargeVisit).
 */
export function bookedSale(input: {
  price: number | string | null
  servicePrice: number | string | null
  serviceId: string | null
  serviceName: string | null
  items: { service_id: string | null; name: string; price: number | string }[]
}): { total: number; lines: SaleLine[] } {
  const total = round3(num(input.price ?? input.servicePrice ?? 0))
  const items = input.items.map((i) => ({ service_id: i.service_id, name: i.name, price: round3(num(i.price)), qty: 1 }))
  const sum = round3(items.reduce((t, l) => t + l.price, 0))
  if (items.length > 0 && Math.abs(sum - total) < 0.001) return { total, lines: items }
  const name = items.length > 0 ? items.map((i) => i.name).join(' + ') : (input.serviceName?.trim() || 'Prestation')
  return { total, lines: [{ service_id: input.serviceId, name, price: total, qty: 1 }] }
}

export type ChargeError = 'bad_discount' | 'no_kridi'

/**
 * The money of one sale. `discount` and `received` are what the owner typed ('' = none / everything paid).
 * `allKridi` = "Tout en kridi". Kridi needs a client file (`canKridi`).
 * `forgive` = "Sme77": what is missing after a typed amount is forgiven, never written as kridi. It only acts on an
 * amount the owner typed below what is due (an empty box means "paid in full", so nothing to forgive); a typed 0
 * makes the visit "offert". "Tout en kridi" wins over it (the sheet never sends both).
 */
export function planCharge(input: {
  total: number
  discount: string
  received: string
  allKridi: boolean
  canKridi: boolean
  forgive?: boolean
}): { ok: true; discount: number; due: number; received: number; kridi: number; forgiven: number } | { ok: false; error: ChargeError } {
  const total = round3(Math.max(0, input.total))
  const typed = input.discount.trim()
  const discount = typed === '' ? 0 : round3(Number(typed.replace(',', '.')))
  if (!Number.isFinite(discount) || discount < 0 || discount > total) return { ok: false, error: 'bad_discount' }
  const due = round3(total - discount)
  const split = input.allKridi ? { received: 0, kridi: due } : splitPayment(due, input.received)
  const forgiven = !input.allKridi && input.forgive ? split.kridi : 0
  const kridi = round3(split.kridi - forgiven)
  if (kridi > 0 && !input.canKridi) return { ok: false, error: 'no_kridi' }
  return { ok: true, discount, due, received: split.received, kridi, forgiven }
}

/**
 * "Changer la prestation" is offered only once the visit has started: the cut is being done or done, so the time
 * on the agenda stays as it is. Changing a future booking (and its length) is a separate feature.
 */
export function canChangeService(startsAt: string, nowMs: number): boolean {
  const t = Date.parse(startsAt)
  return Number.isFinite(t) && t <= nowMs
}
