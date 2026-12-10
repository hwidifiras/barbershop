// SPEC 4.32: automatic WhatsApp reminders the evening before (off by default).
import { describe, expect, it } from 'vitest'
import { autoRemindersReady, dueAutoReminders, inSendWindow, reminderTemplateBody, type AutoReminderAppt } from '@/lib/barbershop-auto-reminders'
import { reminderRef } from '@/lib/barbershop-reminders'

const ready = { auto_reminders: true, meta_whatsapp_phone_number_id: '123', meta_whatsapp_access_token: 'tok', wa_template_reminder: 'rappel_rdv' }

describe('auto reminders (SPEC 4.32)', () => {
  it('needs the switch on AND number, token and template', () => {
    expect(autoRemindersReady(ready)).toBe(true)
    expect(autoRemindersReady({ ...ready, auto_reminders: false })).toBe(false)
    expect(autoRemindersReady({ ...ready, meta_whatsapp_access_token: null })).toBe(false)
    expect(autoRemindersReady({ ...ready, wa_template_reminder: '  ' })).toBe(false)
  })

  it('sends only between 18:00 and 21:00 shop time', () => {
    expect(inSendWindow(17 * 60 + 59)).toBe(false)
    expect(inSendWindow(18 * 60)).toBe(true)
    expect(inSendWindow(20 * 60 + 55)).toBe(true)
    expect(inSendWindow(21 * 60)).toBe(false)
  })

  const appt = (id: string, over: Partial<AutoReminderAppt> = {}): AutoReminderAppt => ({
    id, starts_at: '2026-12-07T10:00:00Z', status: 'confirmed', move_state: null, clients: { name: 'Ali', phone: '23698741' }, ...over,
  })
  const ref = (a: AutoReminderAppt) => reminderRef(a.id, a.starts_at)

  it('skips done, cancelled, waiting moves, no phone, and visits already reminded', () => {
    const list = [
      appt('a'), appt('b', { status: 'paid' }), appt('c', { status: 'cancelled' }), appt('d', { move_state: 'requested' }),
      appt('e', { clients: { name: 'X', phone: null } }), appt('f'), appt('g', { status: 'pending' }),
    ]
    const marked = new Set([ref(list[5])]) // f: the barber already sent it by hand
    expect(dueAutoReminders(list, marked, ref).map((a) => a.id)).toEqual(['a', 'g'])
  })

  it('a moved visit (new time) gets its own reminder', () => {
    const moved = appt('a', { starts_at: '2026-12-07T15:00:00Z' })
    const marked = new Set([reminderRef('a', '2026-12-07T10:00:00Z')])
    expect(dueAutoReminders([moved], marked, ref)).toHaveLength(1)
  })

  it('builds the Meta template message with the 4 variables in order and +216 added', () => {
    expect(reminderTemplateBody({ phone: '23 698 741', template: 'rappel_rdv', language: null, name: 'Ali', day: 'lundi 7 décembre', time: '11:00', shop: 'Nouri milano' }))
      .toEqual({
        messaging_product: 'whatsapp', to: '21623698741', type: 'template',
        template: {
          name: 'rappel_rdv', language: { code: 'fr' },
          components: [{ type: 'body', parameters: [
            { type: 'text', text: 'Ali' }, { type: 'text', text: 'lundi 7 décembre' }, { type: 'text', text: '11:00' }, { type: 'text', text: 'Nouri milano' },
          ] }],
        },
      })
  })

  it('no message without a usable number or template', () => {
    expect(reminderTemplateBody({ phone: '', template: 'x', name: 'A', day: 'd', time: 't', shop: 's' })).toBeNull()
    expect(reminderTemplateBody({ phone: '23698741', template: ' ', name: 'A', day: 'd', time: 't', shop: 's' })).toBeNull()
  })
})
