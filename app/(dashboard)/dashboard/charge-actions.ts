'use server'

// Owner's "Encaisser" sheet (docs/barbershop-mode/SPEC.md 4.37). Server only: the shop comes from the signed-in
// owner, every amount is computed here (lib/barbershop-charge.ts), never taken from the browser. Runs with the
// owner's own session (RLS applies) and still filters every query by his shop.

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import type { Json } from '@/lib/supabase/database.types'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import { isBarbershopMode } from '@/lib/vertical'
import { balanceOf } from '@/lib/kridi'
import { resolveBooking, type CartService } from '@/lib/barbershop-cart'
import { localYmd } from '@/lib/barbershop-today'
import { bookedSale, canChangeService, planCharge, type SaleLine } from '@/lib/barbershop-charge'

export interface ChargeService {
  id: string; name: string; price: number; duration_min: number
  kind: 'main' | 'supplement'; bookable_alone: boolean; includes: string[]; exclusive_group: string | null
}

export interface ChargeData {
  id: string
  client: { id: string; name: string; phone: string | null } | null
  barber: string | null
  startsAt: string
  total: number
  lines: SaleLine[]
  /** Booked lines add up to more than the price (an offer): the difference, shown as a line. */
  offerDiscount: number
  serviceId: string | null
  owes: number
  canChange: boolean
  services: ChargeService[]
  productsOn: boolean
}

export type LoadResult = { ok: true; data: ChargeData } | { ok: false; error: 'not_allowed' | 'already' | 'closed' | 'failed' }
export type ChargeResult = { ok: true; received: number; kridi: number; forgiven: number } | { ok: false; error: 'not_allowed' | 'already' | 'closed' | 'bad_discount' | 'no_kridi' | 'bad_service' | 'failed' }

const uuid = z.string().uuid()
const OPEN = ['pending', 'confirmed', 'completed']

async function owner() {
  const user = await getAuthUser()
  if (!user) return null
  const business = await getBusinessForOwner(user.id)
  if (!business || !isBarbershopMode(business)) return null
  return business
}

type Db = Awaited<ReturnType<typeof createClient>>

async function visitOf(db: Db, businessId: string, id: string) {
  const { data } = await db.from('appointments')
    .select('id, status, starts_at, price, client_id, employee_id, service_id, services(name, price), employees(name)')
    .eq('id', id).eq('business_id', businessId).maybeSingle()
  return data
}

async function alreadyPaid(db: Db, businessId: string, id: string) {
  const { data } = await db.from('transactions').select('id').eq('business_id', businessId).eq('appointment_id', id).eq('status', 'completed').limit(1)
  return (data?.length ?? 0) > 0
}

async function servicesOf(db: Db, businessId: string): Promise<ChargeService[]> {
  const { data } = await db.from('services')
    .select('id, name, price, duration_min, kind, bookable_alone, includes, exclusive_group')
    .eq('business_id', businessId).eq('is_active', true).order('name')
  return (data ?? []).map((s) => ({
    id: s.id, name: s.name, price: Number(s.price), duration_min: s.duration_min,
    kind: s.kind === 'supplement' ? 'supplement' : 'main', bookable_alone: !!s.bookable_alone,
    includes: s.includes ?? [], exclusive_group: s.exclusive_group ?? null,
  }))
}

/** Everything the sheet shows, read fresh when it opens. */
export async function loadCharge(id: string): Promise<LoadResult> {
  const business = await owner()
  if (!business || !uuid.safeParse(id).success) return { ok: false, error: 'not_allowed' }
  const db = await createClient()
  const v = await visitOf(db, business.id, id)
  if (!v) return { ok: false, error: 'not_allowed' }
  if (v.status === 'paid') return { ok: false, error: 'already' }
  if (!OPEN.includes(v.status)) return { ok: false, error: 'closed' }
  if (await alreadyPaid(db, business.id, v.id)) return { ok: false, error: 'already' }

  const [{ data: items }, { data: client }, services] = await Promise.all([
    db.from('appointment_items').select('service_id, name, price, position').eq('appointment_id', v.id).eq('business_id', business.id).order('position'),
    v.client_id ? db.from('clients').select('id, name, phone').eq('id', v.client_id).eq('business_id', business.id).maybeSingle() : Promise.resolve({ data: null }),
    servicesOf(db, business.id),
  ])
  const { data: ledger } = client
    ? await db.from('client_ledger').select('kind, amount').eq('business_id', business.id).eq('client_id', client.id)
    : { data: [] as { kind: string; amount: number }[] }

  const svc = v.services as unknown as { name: string; price: number } | null
  const sale = bookedSale({ price: v.price, servicePrice: svc?.price ?? null, serviceId: v.service_id, serviceName: svc?.name ?? null, items: items ?? [] })
  // Show each booked line even under an offer, with the offer's difference as its own line.
  const shown = (items ?? []).length > 1 || sale.lines.length > 1
    ? (items ?? []).map((i) => ({ service_id: i.service_id, name: i.name, price: Number(i.price), qty: 1 }))
    : sale.lines
  const listTotal = shown.reduce((t, l) => t + l.price, 0)
  const offerDiscount = Math.max(0, Math.round((listTotal - sale.total) * 1000) / 1000)

  return {
    ok: true,
    data: {
      id: v.id,
      client: client ? { id: client.id, name: client.name, phone: client.phone } : null,
      barber: (v.employees as unknown as { name: string } | null)?.name ?? null,
      startsAt: v.starts_at,
      total: sale.total,
      lines: shown,
      offerDiscount,
      serviceId: v.service_id,
      owes: balanceOf(ledger ?? []),
      canChange: canChangeService(v.starts_at, Date.now()),
      services,
      productsOn: (business.enabled_modules ?? []).includes('inventory'),
    },
  }
}

const Input = z.object({
  id: uuid,
  discount: z.string().max(12),
  received: z.string().max(12),
  allKridi: z.boolean(),
  /** "Sme77": what is missing after the typed amount is forgiven, not written as kridi. */
  forgive: z.boolean().optional(),
  /** "Changer la prestation": the service really done, plus supplements. Omitted = what was booked. */
  change: z.object({ serviceId: uuid, extras: z.array(uuid).max(10) }).optional(),
})

/** Records the sale, the kridi part, and closes the visit as paid. */
export async function chargeAsOwner(input: unknown): Promise<ChargeResult> {
  const business = await owner()
  const p = Input.safeParse(input)
  if (!business || !p.success) return { ok: false, error: 'not_allowed' }
  const db = await createClient()
  const v = await visitOf(db, business.id, p.data.id)
  if (!v) return { ok: false, error: 'not_allowed' }
  if (v.status === 'paid') return { ok: false, error: 'already' }
  if (!OPEN.includes(v.status)) return { ok: false, error: 'closed' }
  if (await alreadyPaid(db, business.id, v.id)) return { ok: false, error: 'already' }

  // What is charged: the booking as it is, or the service really done (owner's change, started visits only).
  let total: number
  let lines: SaleLine[]
  let changed: { serviceId: string; price: number; summary: string; lines: { service_id: string; name: string; price: number; duration_min: number }[] } | null = null
  if (p.data.change) {
    if (!canChangeService(v.starts_at, Date.now())) return { ok: false, error: 'not_allowed' }
    const services = await servicesOf(db, business.id)
    const cart: CartService[] = services.map((s) => ({ ...s, bookable_online: true, is_active: true }))
    const r = resolveBooking({
      serviceId: p.data.change.serviceId, extraServiceIds: p.data.change.extras,
      date: localYmd(new Date(), business.timezone ?? 'UTC'), services: cart, offers: [],
    })
    if (!r.ok) return { ok: false, error: 'bad_service' }
    total = r.totalPrice
    lines = r.lines.map((l) => ({ service_id: l.service_id, name: l.name, price: l.price, qty: 1 }))
    changed = { serviceId: p.data.change.serviceId, price: r.totalPrice, summary: r.summary, lines: r.lines }
  } else {
    const { data: items } = await db.from('appointment_items').select('service_id, name, price').eq('appointment_id', v.id).eq('business_id', business.id).order('position')
    const svc = v.services as unknown as { name: string; price: number } | null
    const sale = bookedSale({ price: v.price, servicePrice: svc?.price ?? null, serviceId: v.service_id, serviceName: svc?.name ?? null, items: items ?? [] })
    total = sale.total
    lines = sale.lines
  }

  const plan = planCharge({ total, discount: p.data.discount, received: p.data.received, allKridi: p.data.allKridi, canKridi: !!v.client_id, forgive: p.data.forgive === true })
  if (!plan.ok) return { ok: false, error: plan.error }

  // Same shape as the full Caisse: full prices in `items`, money really received in `amount`.
  const { data: tx, error } = await db.from('transactions').insert({
    business_id: business.id, appointment_id: v.id, client_id: v.client_id, employee_id: v.employee_id,
    amount: plan.received, payment_method: 'cash', status: 'completed', items: lines as unknown as Json,
    // Migration 066. Only sent on a Sme77 sale, so ordinary sales never depend on the new column.
    ...(plan.forgiven > 0 ? { forgiven: plan.forgiven } : {}),
  }).select('id').single()
  // Migration 058: one completed sale per visit (double tap, a barber at the same time).
  if (error?.code === '23505') return { ok: false, error: 'already' }
  if (error || !tx) return { ok: false, error: 'failed' }

  if (plan.kridi > 0 && v.client_id) {
    const { error: kErr } = await db.from('client_ledger').insert({
      business_id: business.id, client_id: v.client_id, kind: 'credit', amount: plan.kridi, transaction_id: tx.id,
    })
    if (kErr) {
      // Never keep a sale whose unpaid part was not recorded (no delete right on sales: mark it refunded).
      await db.from('transactions').update({ status: 'refunded' }).eq('id', tx.id).eq('business_id', business.id)
      return { ok: false, error: 'failed' }
    }
  }

  // The visit now says what was really done, so the client's history and the agenda are right. Its time is kept.
  if (changed) {
    const { error: aErr } = await db.from('appointments').update({
      service_id: changed.serviceId, price: changed.price, items_summary: changed.lines.length > 1 ? changed.summary : null,
    }).eq('id', v.id).eq('business_id', business.id)
    if (aErr) console.error('[charge] change service:', aErr.message)
    else {
      await db.from('appointment_items').delete().eq('appointment_id', v.id).eq('business_id', business.id)
      if (changed.lines.length > 1) {
        const { error: iErr } = await db.from('appointment_items').insert(changed.lines.map((l, i) => ({
          appointment_id: v.id, business_id: business.id, service_id: l.service_id, name: l.name, price: l.price, duration_min: l.duration_min, position: i,
        })))
        if (iErr) console.error('[charge] change lines:', iErr.message)
      }
    }
  }

  const { error: paidErr } = await db.from('appointments').update({ status: 'paid' }).eq('id', v.id).eq('business_id', business.id)
  if (paidErr) console.error('[charge] mark paid:', paidErr.message)
  revalidatePath('/dashboard')
  revalidatePath('/booking')
  revalidatePath('/non-encaisses')
  return { ok: true, received: plan.received, kridi: plan.kridi, forgiven: plan.forgiven }
}
