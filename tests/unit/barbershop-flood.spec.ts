import { describe, expect, it } from 'vitest'
import {
  floodAlertRef, floodCheck, NEW_CLIENTS_PER_DAY, NEW_CLIENTS_PER_HOUR, ONLINE_BOOKINGS_PER_PHONE_DAY,
} from '@/lib/barbershop-flood'

const base = { isNewClient: true, newClientsLastHour: 0, newClientsLastDay: 0, phoneBookingsLastDay: 0 }

describe('floodCheck', () => {
  it('a normal new client books', () => {
    expect(floodCheck(base)).toEqual({ ok: true })
  })
  it('new clients: refused once the hourly cap is reached', () => {
    expect(floodCheck({ ...base, newClientsLastHour: NEW_CLIENTS_PER_HOUR - 1 })).toEqual({ ok: true })
    expect(floodCheck({ ...base, newClientsLastHour: NEW_CLIENTS_PER_HOUR })).toEqual({ ok: false, reason: 'shop_hour' })
  })
  it('new clients: refused once the daily cap is reached', () => {
    expect(floodCheck({ ...base, newClientsLastDay: NEW_CLIENTS_PER_DAY })).toEqual({ ok: false, reason: 'shop_day' })
  })
  it('a known client is never stopped by the shop caps', () => {
    expect(floodCheck({ ...base, isNewClient: false, newClientsLastHour: 999, newClientsLastDay: 999 })).toEqual({ ok: true })
  })
  it('a known number: 2 online bookings a day, not 3', () => {
    const known = { ...base, isNewClient: false }
    expect(floodCheck({ ...known, phoneBookingsLastDay: ONLINE_BOOKINGS_PER_PHONE_DAY - 1 })).toEqual({ ok: true })
    expect(floodCheck({ ...known, phoneBookingsLastDay: ONLINE_BOOKINGS_PER_PHONE_DAY })).toEqual({ ok: false, reason: 'phone_day' })
  })
})

describe('floodAlertRef', () => {
  it('same hour, same ref (one alert); next hour, new ref', () => {
    const a = floodAlertRef('b1', new Date('2026-12-05T14:05:00Z'))
    expect(a).toBe(floodAlertRef('b1', new Date('2026-12-05T14:59:00Z')))
    expect(a).not.toBe(floodAlertRef('b1', new Date('2026-12-05T15:00:00Z')))
  })
})
