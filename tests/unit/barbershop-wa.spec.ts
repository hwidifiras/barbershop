import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  WA_DEFAULTS, allowedByPause, applyPreset, averageGapDays, budgetAllows, categoryOf, clientBlock, clientChangeForError,
  comebackDue, dedupeKey, escalatePause, isStartText, isStopText, kindSwitchOn, nextStatus, parseWaHook, parseWaSettings,
  pauseForQuality, pauseForQualityEvent, presetOf, reminderDue, templateBody, usageOf, type WaClient,
} from '@/lib/barbershop-wa'
import { waSignatureOk } from '@/lib/barbershop-wa-sign'

const S = WA_DEFAULTS

describe('settings', () => {
  it('fills defaults and ignores junk', () => {
    expect(parseWaSettings(null)).toEqual(S)
    expect(parseWaSettings({ reminderHours: 5, delayMin: 'x', budgetUsd: -3, confirm: 'yes' })).toEqual(S)
    const s = parseWaSettings({ reminderHours: 0, delayMin: 30, comeback: true, budgetUsd: 25 })
    expect(s.reminderHours).toBe(0)
    expect(s.delayMin).toBe(30)
    expect(s.comeback).toBe(true)
    expect(s.budgetUsd).toBe(25)
  })
  it('presets change switches only', () => {
    const s = { ...S, reminderHours: 6, budgetUsd: 3 }
    const e = applyPreset(s, 'essentiel')
    expect(e).toMatchObject({ confirm: true, move: true, cancel: true, reminder: true, delay: false, comeback: false, reminderHours: 6, budgetUsd: 3 })
    expect(presetOf(e)).toBe('essentiel')
    expect(presetOf(applyPreset(s, 'complet'))).toBe('complet')
    expect(presetOf(applyPreset(s, 'marketing'))).toBe('marketing')
    expect(presetOf({ ...e, cancel: false })).toBeNull()
  })
  it('one switch covers both move answers', () => {
    expect(kindSwitchOn({ ...S, move: false }, 'move_ok')).toBe(false)
    expect(kindSwitchOn({ ...S, move: false }, 'move_no')).toBe(false)
    expect(categoryOf('comeback')).toBe('marketing')
    expect(categoryOf('reminder')).toBe('utility')
  })
})

describe('spam protection', () => {
  it('pause marketing stops only marketing', () => {
    expect(allowedByPause('comeback', 'marketing')).toBe(false)
    expect(allowedByPause('reminder', 'marketing')).toBe(true)
  })
  it('pause all keeps only essential booking messages', () => {
    for (const k of ['confirm', 'cancel', 'move_ok', 'move_no'] as const) expect(allowedByPause(k, 'all')).toBe(true)
    for (const k of ['reminder', 'delay', 'comeback'] as const) expect(allowedByPause(k, 'all')).toBe(false)
    expect(allowedByPause('comeback', null)).toBe(true)
  })
  it('only ever escalates (resuming is the owner)', () => {
    expect(escalatePause(null, 'marketing')).toBe('marketing')
    expect(escalatePause('marketing', 'all')).toBe('all')
    expect(escalatePause('all', 'marketing')).toBe('all')
    expect(escalatePause('marketing', null)).toBe('marketing')
  })
  it('maps Meta quality and events', () => {
    expect(pauseForQuality('GREEN')).toBeNull()
    expect(pauseForQuality('YELLOW')).toBe('marketing')
    expect(pauseForQuality('RED')).toBe('all')
    expect(pauseForQualityEvent('FLAGGED')).toBe('marketing')
    expect(pauseForQualityEvent('DOWNGRADE')).toBe('all')
    expect(pauseForQualityEvent('UNFLAGGED')).toBeNull()
  })
})

describe('clients', () => {
  const c: WaClient = { phone: '50 300 200', wa_optin: true, wa_marketing: false, wa_status: null, wa_stopped_at: null }
  it('booking messages need the WhatsApp box', () => {
    expect(clientBlock(c, 'confirm')).toBeNull()
    expect(clientBlock({ ...c, wa_optin: false }, 'reminder')).toBe('no_optin')
    expect(clientBlock({ ...c, phone: null }, 'confirm')).toBe('no_phone')
    expect(clientBlock({ ...c, wa_status: 'unreachable' }, 'confirm')).toBe('unreachable')
  })
  it('marketing needs its own box and no STOP', () => {
    expect(clientBlock(c, 'comeback')).toBe('no_optin')
    expect(clientBlock({ ...c, wa_marketing: true }, 'comeback')).toBeNull()
    expect(clientBlock({ ...c, wa_marketing: true, wa_stopped_at: '2026-12-01' }, 'comeback')).toBe('stopped')
    // A STOP does not stop booking messages.
    expect(clientBlock({ ...c, wa_stopped_at: '2026-12-01' }, 'reminder')).toBeNull()
  })
  it('understands STOP the ways clients write it', () => {
    for (const t of ['STOP', 'stop', 'Stop.', ' arrêt ', 'Arrêter', 'ستوب', 'stop svp']) expect(isStopText(t)).toBe(true)
    for (const t of ['', 'ok merci', 'je ne peux pas stopper ma voiture devant le salon ce soir désolé', 'stopper']) expect(isStopText(t)).toBe(false)
    expect(isStartText('START')).toBe(true)
    expect(isStartText('start now')).toBe(false)
  })
  it('error codes change the client', () => {
    expect(clientChangeForError(131026)).toEqual({ wa_status: 'unreachable' })
    expect(clientChangeForError(131050)).toEqual({ stopped: true })
    expect(clientChangeForError(131049)).toBeNull()
    expect(clientChangeForError(null)).toBeNull()
  })
})

describe('reminderDue', () => {
  // Shop in UTC to keep the clock simple: minutes = UTC minutes.
  const at = (iso: string) => Date.parse(iso)
  const appt = (starts: string, created = '2026-12-01T10:00:00Z') => ({ id: 'a', starts_at: starts, created_at: created, status: 'confirmed', move_state: null })
  const local = (now: string, starts: string) => {
    const n = new Date(now), s = new Date(starts)
    return { nowMin: n.getUTCHours() * 60 + n.getUTCMinutes(), startMin: s.getUTCHours() * 60 + s.getUTCMinutes(), dayDiff: Math.round((Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()) - Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())) / 86400000) }
  }
  const due = (now: string, starts: string, s = S, created?: string) => reminderDue(appt(starts, created), at(now), s, local(now, starts))

  it('3 h before a 15:00 visit: from 12:00, not before', () => {
    expect(due('2026-12-10T11:55:00Z', '2026-12-10T15:00:00Z')).toBe(false)
    expect(due('2026-12-10T12:00:00Z', '2026-12-10T15:00:00Z')).toBe(true)
    expect(due('2026-12-10T14:30:00Z', '2026-12-10T15:00:00Z')).toBe(true)
    expect(due('2026-12-10T15:01:00Z', '2026-12-10T15:00:00Z')).toBe(false)
  })
  it('not when booked inside the reminder window (the confirmation is enough)', () => {
    expect(due('2026-12-10T12:30:00Z', '2026-12-10T15:00:00Z', S, '2026-12-10T12:20:00Z')).toBe(false)
  })
  it('a 9:00 visit (due 6:00 at night) is reminded the evening before', () => {
    expect(due('2026-12-09T18:30:00Z', '2026-12-10T09:00:00Z')).toBe(true)
    expect(due('2026-12-09T17:00:00Z', '2026-12-10T09:00:00Z')).toBe(false)
    expect(due('2026-12-10T06:00:00Z', '2026-12-10T09:00:00Z')).toBe(false)
  })
  it('a 10:00 visit whose evening was missed gets it at 9:00', () => {
    expect(due('2026-12-10T09:00:00Z', '2026-12-10T10:30:00Z', S, '2026-12-10T07:30:00Z')).toBe(false) // booked 3 h before: confirmation is enough
    expect(due('2026-12-10T09:00:00Z', '2026-12-10T11:00:00Z', S, '2026-12-01T22:00:00Z')).toBe(true)
  })
  it('evening mode: 18:00–21:00 the day before only', () => {
    const eve = { ...S, reminderHours: 0 }
    expect(due('2026-12-09T18:00:00Z', '2026-12-10T15:00:00Z', eve)).toBe(true)
    expect(due('2026-12-09T21:00:00Z', '2026-12-10T15:00:00Z', eve)).toBe(false)
    expect(due('2026-12-10T12:00:00Z', '2026-12-10T15:00:00Z', eve)).toBe(false)
  })
  it('never for a cancelled visit or a waiting move request', () => {
    const now = '2026-12-10T12:00:00Z', st = '2026-12-10T15:00:00Z'
    expect(reminderDue({ ...appt(st), status: 'cancelled' }, at(now), S, local(now, st))).toBe(false)
    expect(reminderDue({ ...appt(st), move_state: 'requested' }, at(now), S, local(now, st))).toBe(false)
  })
})

describe('revenez (marketing)', () => {
  it('average gap needs enough visits', () => {
    expect(averageGapDays(['2026-10-01', '2026-10-21'], 3)).toBeNull()
    expect(averageGapDays(['2026-10-01', '2026-10-21', '2026-11-10'], 3)).toBe(20)
    expect(averageGapDays(['2026-10-01', '2026-10-01', '2026-10-21', '2026-11-10'], 3)).toBe(20)
  })
  const visits = ['2026-10-01', '2026-10-21', '2026-11-10'] // every 20 days
  it('due after rhythm + grace days, not before', () => {
    expect(comebackDue(visits, '2026-12-04', false, S)).toBeNull() // 24 days < 20 + 5
    expect(comebackDue(visits, '2026-12-05', false, S)).toEqual({ days: 25, lastYmd: '2026-11-10' })
  })
  it('never with a coming booking, or when gone for good', () => {
    expect(comebackDue(visits, '2026-12-20', true, S)).toBeNull()
    expect(comebackDue(visits, '2027-04-01', false, S)).toBeNull()
  })
  it('once per absence (key = last visit day)', () => {
    expect(dedupeKey('comeback', { clientId: 'c', lastYmd: '2026-11-10' })).toBe('comeback:c:2026-11-10')
    expect(dedupeKey('reminder', { appointmentId: 'a', startsAt: '2026-12-10T15:00:00Z' })).toBe(`reminder:a@${Date.parse('2026-12-10T15:00:00Z')}`)
    expect(dedupeKey('confirm', { appointmentId: 'a' })).toBe('confirm:a')
  })
})

describe('message body', () => {
  it('builds a French template with variables in order', () => {
    const b = templateBody({ phone: '50 300 200', template: 'hj_rappel', vars: ['Ali', "aujourd'hui", '15:30', 'Nouri'] }) as { to: string; template: { name: string; language: { code: string }; components: { parameters: { text: string }[] }[] } }
    expect(b.to).toBe('21650300200')
    expect(b.template.name).toBe('hj_rappel')
    expect(b.template.language.code).toBe('fr')
    expect(b.template.components[0].parameters.map((p) => p.text)).toEqual(['Ali', "aujourd'hui", '15:30', 'Nouri'])
  })
  it('no body for an unusable number; empty variable becomes "-"', () => {
    expect(templateBody({ phone: '12', template: 'x', vars: [] })).toBeNull()
    const b = templateBody({ phone: '50300200', template: 'x', vars: ['  '] }) as { template: { components: { parameters: { text: string }[] }[] } }
    expect(b.template.components[0].parameters[0].text).toBe('-')
    const hello = templateBody({ phone: '50300200', template: 'hello_world', language: 'en_US', vars: [] }) as { template: Record<string, unknown> }
    expect(hello.template.components).toBeUndefined()
  })
})

describe('usage and budget', () => {
  const rows = [
    { kind: 'confirm', category: 'utility', status: 'delivered', cost_usd: 0.004 },
    { kind: 'reminder', category: 'utility', status: 'read', cost_usd: '0.004' },
    { kind: 'comeback', category: 'marketing', status: 'sent', cost_usd: 0.0225 },
    { kind: 'confirm', category: 'utility', status: 'failed', cost_usd: 0 },
    { kind: 'test', category: 'utility', status: 'delivered', cost_usd: 0.004 },
  ]
  it('counts by kind; failed apart; tests ignored', () => {
    const u = usageOf(rows, { ...S, budgetUsd: 1 })
    expect(u.byKind).toEqual({ confirm: 1, reminder: 1, comeback: 1 })
    expect(u.utility).toBe(2)
    expect(u.marketing).toBe(1)
    expect(u.failed).toBe(1)
    expect(u.costUsd).toBeCloseTo(0.0305, 4)
    expect(u.budgetShare).toBeCloseTo(0.0305, 4)
  })
  it('budget stops marketing only', () => {
    expect(budgetAllows('comeback', { costUsd: 9.99 }, S)).toBe(false)
    expect(budgetAllows('comeback', { costUsd: 9.9 }, S)).toBe(true)
    expect(budgetAllows('reminder', { costUsd: 500 }, S)).toBe(true)
  })
})

describe('webhook', () => {
  it('status never goes back; failed wins', () => {
    expect(nextStatus('read', 'delivered')).toBe('read')
    expect(nextStatus('sent', 'delivered')).toBe('delivered')
    expect(nextStatus('delivered', 'failed')).toBe('failed')
    expect(nextStatus('sent', 'weird')).toBe('sent')
  })
  it('reads statuses, replies and quality events', () => {
    const ev = parseWaHook({
      entry: [{ changes: [
        { field: 'messages', value: {
          metadata: { phone_number_id: '111' },
          statuses: [{ id: 'wamid.A', status: 'failed', errors: [{ code: 131026, title: 'Message undeliverable' }] }],
          contacts: [{ wa_id: '21650300200', profile: { name: 'Ali' } }],
          messages: [{ from: '21650300200', type: 'text', text: { body: 'STOP' } }, { from: '21650300200', type: 'button', button: { payload: 'Stop', text: 'Stop' } }],
        } },
        { field: 'phone_number_quality_update', value: { event: 'FLAGGED', current_limit: 'TIER_1K' } },
      ] }],
    })
    expect(ev).toEqual([
      { type: 'status', phoneNumberId: '111', wamid: 'wamid.A', status: 'failed', errorCode: 131026, errorTitle: 'Message undeliverable' },
      { type: 'message', phoneNumberId: '111', from: '21650300200', text: 'STOP', name: 'Ali' },
      { type: 'message', phoneNumberId: '111', from: '21650300200', text: 'Stop', name: 'Ali' },
      { type: 'quality', event: 'FLAGGED', currentLimit: 'TIER_1K' },
    ])
    expect(parseWaHook(null)).toEqual([])
    expect(parseWaHook({ entry: [{ changes: [{ field: 'messages' }] }] })).toEqual([])
  })
  it('accepts only calls signed with the app secret', () => {
    const raw = '{"entry":[]}'
    const sig = 'sha256=' + createHmac('sha256', 'abc123').update(raw).digest('hex')
    expect(waSignatureOk(raw, sig, 'abc123')).toBe(true)
    expect(waSignatureOk(raw, sig, 'other')).toBe(false)
    expect(waSignatureOk(raw + ' ', sig, 'abc123')).toBe(false)
    expect(waSignatureOk(raw, null, 'abc123')).toBe(false)
    expect(waSignatureOk(raw, 'sha256=zz', 'abc123')).toBe(false)
  })
})
