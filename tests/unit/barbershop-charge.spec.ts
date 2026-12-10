import { describe, it, expect } from 'vitest'
import { bookedSale, canChangeService, planCharge } from '@/lib/barbershop-charge'

describe('bookedSale', () => {
  it('single service: one line at the visit price', () => {
    expect(bookedSale({ price: 20, servicePrice: 25, serviceId: 's1', serviceName: 'Coupe', items: [] }))
      .toEqual({ total: 20, lines: [{ service_id: 's1', name: 'Coupe', price: 20, qty: 1 }] })
  })
  it('no visit price: falls back to the service price', () => {
    expect(bookedSale({ price: null, servicePrice: '15', serviceId: 's1', serviceName: 'Barbe', items: [] }).total).toBe(15)
  })
  it('lines that add up to the price are kept', () => {
    const r = bookedSale({ price: 30, servicePrice: 20, serviceId: 's1', serviceName: 'Coupe', items: [
      { service_id: 's1', name: 'Coupe', price: 20 }, { service_id: 's2', name: 'Barbe', price: '10' },
    ] })
    expect(r.lines).toHaveLength(2)
    expect(r.total).toBe(30)
  })
  it('an offer (lines above the price): one combined line at the offer price', () => {
    const r = bookedSale({ price: 25, servicePrice: 20, serviceId: 's1', serviceName: 'Coupe', items: [
      { service_id: 's1', name: 'Coupe', price: 20 }, { service_id: 's2', name: 'Barbe', price: 10 },
    ] })
    expect(r).toEqual({ total: 25, lines: [{ service_id: 's1', name: 'Coupe + Barbe', price: 25, qty: 1 }] })
  })
  it('no name anywhere: "Prestation"', () => {
    expect(bookedSale({ price: 10, servicePrice: null, serviceId: null, serviceName: ' ', items: [] }).lines[0].name).toBe('Prestation')
  })
})

describe('planCharge', () => {
  const base = { total: 20, discount: '', received: '', allKridi: false, canKridi: true }
  it('nothing typed: everything paid', () => {
    expect(planCharge(base)).toEqual({ ok: true, discount: 0, due: 20, received: 20, kridi: 0, forgiven: 0 })
  })
  it('less received: the rest is kridi', () => {
    expect(planCharge({ ...base, received: '15' })).toEqual({ ok: true, discount: 0, due: 20, received: 15, kridi: 5, forgiven: 0 })
  })
  it('more received than due: capped (no change counted as takings)', () => {
    expect(planCharge({ ...base, received: '50' })).toMatchObject({ received: 20, kridi: 0 })
  })
  it('discount lowers what is due, comma accepted', () => {
    expect(planCharge({ ...base, discount: '2,5' })).toEqual({ ok: true, discount: 2.5, due: 17.5, received: 17.5, kridi: 0, forgiven: 0 })
  })
  it('discount above the total or negative is refused', () => {
    expect(planCharge({ ...base, discount: '21' })).toEqual({ ok: false, error: 'bad_discount' })
    expect(planCharge({ ...base, discount: '-1' })).toEqual({ ok: false, error: 'bad_discount' })
    expect(planCharge({ ...base, discount: 'abc' })).toEqual({ ok: false, error: 'bad_discount' })
  })
  it('full discount: free, nothing received, no kridi', () => {
    expect(planCharge({ ...base, discount: '20' })).toEqual({ ok: true, discount: 20, due: 0, received: 0, kridi: 0, forgiven: 0 })
  })
  it('"Tout en kridi": nothing received', () => {
    expect(planCharge({ ...base, allKridi: true, received: '20' })).toEqual({ ok: true, discount: 0, due: 20, received: 0, kridi: 20, forgiven: 0 })
  })
  it('kridi without a client file is refused', () => {
    expect(planCharge({ ...base, canKridi: false, received: '10' })).toEqual({ ok: false, error: 'no_kridi' })
    expect(planCharge({ ...base, canKridi: false, allKridi: true })).toEqual({ ok: false, error: 'no_kridi' })
    expect(planCharge({ ...base, canKridi: false })).toMatchObject({ ok: true, kridi: 0 })
  })
})

describe('planCharge with Sme77 (forgive the rest, no kridi)', () => {
  const base = { total: 20, discount: '', received: '', allKridi: false, canKridi: true, forgive: true }
  it('15 received of 20: 5 forgiven, nothing in kridi', () => {
    expect(planCharge({ ...base, received: '15' })).toEqual({ ok: true, discount: 0, due: 20, received: 15, kridi: 0, forgiven: 5 })
  })
  it('empty box means paid in full: nothing to forgive', () => {
    expect(planCharge(base)).toEqual({ ok: true, discount: 0, due: 20, received: 20, kridi: 0, forgiven: 0 })
  })
  it('typed 0: offert, everything forgiven', () => {
    expect(planCharge({ ...base, received: '0' })).toEqual({ ok: true, discount: 0, due: 20, received: 0, kridi: 0, forgiven: 20 })
  })
  it('walk-in without a client file: allowed, since nothing goes to kridi', () => {
    expect(planCharge({ ...base, canKridi: false, received: '15' })).toMatchObject({ ok: true, kridi: 0, forgiven: 5 })
  })
  it('works after a remise: forgiven is counted on what is still due', () => {
    expect(planCharge({ ...base, discount: '2', received: '15' })).toEqual({ ok: true, discount: 2, due: 18, received: 15, kridi: 0, forgiven: 3 })
  })
  it('paid in full or more: nothing forgiven', () => {
    expect(planCharge({ ...base, received: '25' })).toMatchObject({ received: 20, kridi: 0, forgiven: 0 })
  })
  it('"Tout en kridi" wins: the debt is kept', () => {
    expect(planCharge({ ...base, allKridi: true })).toEqual({ ok: true, discount: 0, due: 20, received: 0, kridi: 20, forgiven: 0 })
  })
  it('a bad remise is still refused', () => {
    expect(planCharge({ ...base, discount: '30', received: '0' })).toEqual({ ok: false, error: 'bad_discount' })
  })
})

describe('canChangeService', () => {
  const now = Date.parse('2026-12-09T10:00:00Z')
  it('started or past visit: yes', () => {
    expect(canChangeService('2026-12-09T09:30:00Z', now)).toBe(true)
    expect(canChangeService('2026-12-09T10:00:00Z', now)).toBe(true)
  })
  it('future visit or bad date: no', () => {
    expect(canChangeService('2026-12-09T10:30:00Z', now)).toBe(false)
    expect(canChangeService('nope', now)).toBe(false)
  })
})
