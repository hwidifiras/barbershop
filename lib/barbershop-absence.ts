// Absences and closures on top of the weekly hours (docs/barbershop-mode/SPEC.md 4.20). Pure helpers,
// unit-tested in tests/unit/barbershop-absence.spec.ts. Rows live in `time_off` (migration 048); a
// barber's regular weekly day off is `employees.days_off` (0 = Sunday ... 6 = Saturday).

import { addDaysYmd, zonedDateTime } from '@/lib/barbershop-today'
import type { BookedRange } from '@/lib/barbershop-slots'

export interface TimeOff {
  id: string
  employee_id: string | null // null = the whole shop is closed
  starts_at: string
  ends_at: string
  note: string | null
}

export interface AbsenceInput {
  from: string // YYYY-MM-DD
  to: string // YYYY-MM-DD, same as `from` for one day
  allDay: boolean
  startTime?: string // HH:MM, when not all day (one day only)
  endTime?: string
}

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }

/** The stored range: full local days, or hours on one day. Null when the input makes no sense. */
export function absenceRange(input: AbsenceInput, timezone: string): { starts_at: string; ends_at: string } | null {
  if (input.allDay) {
    if (input.to < input.from) return null
    return {
      starts_at: zonedDateTime(input.from, 0, timezone).toISOString(),
      ends_at: zonedDateTime(addDaysYmd(input.to, 1), 0, timezone).toISOString(),
    }
  }
  if (!input.startTime || !input.endTime || toMin(input.endTime) <= toMin(input.startTime)) return null
  return {
    starts_at: zonedDateTime(input.from, toMin(input.startTime), timezone).toISOString(),
    ends_at: zonedDateTime(input.from, toMin(input.endTime), timezone).toISOString(),
  }
}

export const dowOfYmd = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay()

export interface DayAbsence {
  id: string | null // null for a regular weekly day off
  employeeId: string | null
  /** Clipped to the day. */
  from: string
  to: string
  allDay: boolean
  regular: boolean
  note: string | null
}

/** What is off on one local day: closures, barber absences and regular days off. */
export function absencesOn(ymd: string, timezone: string, rows: TimeOff[], barbers: { id: string; days_off?: number[] | null }[]): DayAbsence[] {
  const dayFrom = zonedDateTime(ymd, 0, timezone).getTime()
  const dayTo = zonedDateTime(addDaysYmd(ymd, 1), 0, timezone).getTime()
  const out: DayAbsence[] = []
  for (const r of rows) {
    const s = Date.parse(r.starts_at), e = Date.parse(r.ends_at)
    if (!(s < dayTo && dayFrom < e)) continue
    const from = Math.max(s, dayFrom), to = Math.min(e, dayTo)
    out.push({ id: r.id, employeeId: r.employee_id, from: new Date(from).toISOString(), to: new Date(to).toISOString(), allDay: from === dayFrom && to === dayTo, regular: false, note: r.note })
  }
  const dow = dowOfYmd(ymd)
  for (const b of barbers) {
    if ((b.days_off ?? []).includes(dow)) {
      out.push({ id: null, employeeId: b.id, from: new Date(dayFrom).toISOString(), to: new Date(dayTo).toISOString(), allDay: true, regular: true, note: null })
    }
  }
  // Shop closures first, then by start.
  return out.sort((a, b) => (a.employeeId === null ? 0 : 1) - (b.employeeId === null ? 0 : 1) || a.from.localeCompare(b.from))
}

/**
 * Busy ranges for the barber's free-time pickers (new appointment, Reporter): the absences that concern
 * this barber. The end stays one minute before midnight so "minutes of the day" never reads it as 00:00.
 */
export function absenceBusy(day: DayAbsence[], employeeId: string | null): BookedRange[] {
  return day
    .filter((a) => a.employeeId === null || a.employeeId === employeeId)
    .map((a) => ({ starts_at: a.from, ends_at: a.allDay ? new Date(Date.parse(a.to) - 60_000).toISOString() : a.to }))
}

export interface AffectedAppt { id: string; starts_at: string; ends_at: string; status: string; employee_id: string | null }

/** Clients already booked during a new absence (still to come, not closed). */
export function affectedBy<T extends AffectedAppt>(appts: T[], absence: { employee_id: string | null; starts_at: string; ends_at: string }): T[] {
  const s = Date.parse(absence.starts_at), e = Date.parse(absence.ends_at)
  return appts
    .filter((a) => ['pending', 'confirmed'].includes(a.status))
    .filter((a) => absence.employee_id === null || a.employee_id === absence.employee_id)
    .filter((a) => Date.parse(a.starts_at) < e && s < Date.parse(a.ends_at))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
}

/** One-tap WhatsApp to a client whose visit falls in an absence. */
export function absenceMessage(v: { name: string | null; when: string; shop: string; link: string; barber: string | null }): string {
  const hello = v.name?.trim() ? `Bonjour ${v.name.trim()}` : 'Bonjour'
  const who = v.barber ? `${v.barber} sera absent` : 'le salon sera fermé'
  return `${hello}, désolé : ${who} pour votre rendez-vous du ${v.when} chez ${v.shop}. Choisissez un autre créneau ici : ${v.link} — ou répondez à ce message. Merci !`
}
