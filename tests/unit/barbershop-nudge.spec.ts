import { describe, it, expect } from 'vitest'
import { nudgePayload, pickNudge, type NudgeAppt } from '@/lib/barbershop-nudge'

const t = (hhmm: string) => `2026-11-28T${hhmm}:00Z`
const at = (hhmm: string) => Date.parse(t(hhmm))
const appt = (id: string, start: string, end: string, status = 'confirmed', employee: string | null = 'firas'): NudgeAppt =>
  ({ id, starts_at: t(start), ends_at: t(end), status, employee_id: employee, client_id: `c-${id}`, service_id: 's', client_name: id })

// 14:00 Ahmed, 14:30 Sami, 15:00 Karim, 30 min each.
const day = (ahmedStatus = 'confirmed') => [appt('Ahmed', '14:00', '14:30', ahmedStatus), appt('Sami', '14:30', '15:00'), appt('Karim', '15:00', '15:30')]
const none = new Set<string>()

describe('pickNudge', () => {
  it('Ahmed still open 20 min after his end, Sami due: remind about Ahmed', () => {
    const r = pickNudge(day(), at('14:50'), none, null)
    expect(r?.appt.id).toBe('Ahmed')
    expect(r?.next.id).toBe('Sami')
  })
  it('not before 20 min', () => {
    expect(pickNudge(day(), at('14:49'), none, null)).toBeNull()
  })
  it('tapped in time: nothing', () => {
    expect(pickNudge(day('paid'), at('14:50'), none, null)?.appt.id).not.toBe('Ahmed')
  })
  it('one reminder per client', () => {
    expect(pickNudge(day(), at('14:50'), new Set(['Ahmed']), null)).toBeNull()
  })
  it('30 min gap per shop', () => {
    expect(pickNudge(day(), at('14:50'), none, at('14:30'))).toBeNull()
    expect(pickNudge(day(), at('15:01'), none, at('14:30'))).not.toBeNull()
  })
  it('end of day, nobody next: nothing', () => {
    expect(pickNudge([appt('Ahmed', '18:00', '18:30')], at('19:00'), none, null)).toBeNull()
  })
  it('next client far away (2 h later): nothing', () => {
    expect(pickNudge([appt('Ahmed', '14:00', '14:30'), appt('Karim', '17:00', '17:30')], at('14:55'), none, null)).toBeNull()
  })
  it("another barber's client does not count", () => {
    expect(pickNudge([appt('Ahmed', '14:00', '14:30'), appt('Sami', '14:30', '15:00', 'confirmed', 'ali')], at('14:55'), none, null)).toBeNull()
  })
  it('older than 3 h: left to the Today card', () => {
    expect(pickNudge([appt('Ahmed', '09:00', '09:30'), appt('Karim', '13:00', '13:30')], at('12:45'), none, null)).toBeNull()
  })
})

describe('nudgePayload', () => {
  it('names the client and the next time, opens the payment screen', () => {
    const [ahmed, sami] = day()
    const p = nudgePayload(ahmed, sami, 'UTC', at('14:20'))
    expect(p.title).toBe('Ce client a terminé ?')
    expect(p.body).toBe("Ahmed (14:00) n'est pas encore encaissé. Prochain client à 14:30.")
    expect(p.url.startsWith('/pos?bookingId=Ahmed&from=today')).toBe(true)
    expect(p.tag).toBe('nudge-Ahmed')
  })
  it('next client already due: "attend"', () => {
    const [ahmed, sami] = day()
    expect(nudgePayload(ahmed, sami, 'UTC', at('14:50')).body).toContain('Le client suivant attend.')
  })
})
