'use client'

// Settings → shop card for barbershop mode (docs/barbershop-mode/SPEC.md 4.7, 4.10).
// Booking link + QR code, per-barber links and photos, online-booking switch, and the
// "Barbershop mode" escape-hatch switch. French only, like the rest of the mode.

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import QRCode from 'qrcode'
import { Check, Copy, Download, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { fr, fmt } from '@/lib/barbershop-fr'
import { choiceOf, patchFor, type Rhythm, type RhythmChoice } from '@/lib/barbershop-rhythm'
import { RhythmTabs } from '@/components/barbershop/rhythm-tabs'
import { UNPAID_DAYS_CHOICES, UNPAID_DAYS_DEFAULT } from '@/lib/barbershop-unpaid'

const S = fr.settings

export interface CardBarber { id: string; name: string; avatar_url: string | null; days_off?: number[] }
interface Props {
  business: { id: string; slug: string; online_booking_enabled: boolean; show_delay_estimate?: boolean; show_public_queue?: boolean; time_tabs?: boolean; close_popup?: boolean; wa_manual?: boolean; unpaid_days?: number; notif_center?: boolean; auto_reminders?: boolean; wa_ready?: boolean; fixed_slots?: boolean; rhythm?: unknown; booking_opens_on?: string | null; move_auto_action?: string; move_auto_minutes?: number; booking_default_barber?: string | null }
  barbers: CardBarber[]
  modeOn: boolean
  /** Which part to show: link and online booking (Salon), barber photos and links (Barbiers), the mode switch (Modules). */
  section: 'shop' | 'barbers' | 'mode'
  onAvatarChange?: (id: string, url: string | null) => void
  onDaysOffChange?: (id: string, days: number[]) => void
  /** Days the whole shop is closed (Horaires du salon): shown apart on the day-off buttons. */
  shopClosedDays?: number[]
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) } catch { /* clipboard blocked */ }
      }}
      className="inline-flex items-center gap-1.5 shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
    >
      {done ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {done ? S.copied : S.copy}
    </button>
  )
}

function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-gray-900' : 'bg-gray-300'}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

export function BarbershopShopCard({ business, barbers: initialBarbers, modeOn, section, onAvatarChange, onDaysOffChange, shopClosedDays = [] }: Props) {
  const supabase = createClient()
  const router = useRouter()
  const [origin, setOrigin] = useState('')
  const [qr, setQr] = useState('')
  const [online, setOnline] = useState(business.online_booking_enabled)
  const [showDelay, setShowDelay] = useState(business.show_delay_estimate ?? false)
  const [showFloor, setShowFloor] = useState(business.show_public_queue ?? false)
  const [timeTabs, setTimeTabs] = useState(business.time_tabs ?? false)
  const [autoRem, setAutoRem] = useState(business.auto_reminders ?? false)
  const [rhythm, setRhythm] = useState<RhythmChoice | 'custom'>(choiceOf(business.fixed_slots, business.rhythm))
  const [closePopup, setClosePopup] = useState(business.close_popup ?? false)
  const [waManual, setWaManual] = useState(business.wa_manual ?? false)
  const [unpaidDays, setUnpaidDays] = useState(business.unpaid_days ?? UNPAID_DAYS_DEFAULT)
  const [opensOn, setOpensOn] = useState(business.booking_opens_on ?? '')
  const [moveAction, setMoveAction] = useState(business.move_auto_action === 'refuse' ? 'refuse' : 'accept')
  const [moveMinutes, setMoveMinutes] = useState(business.move_auto_minutes ?? 120)
  const [defaultBarber, setDefaultBarber] = useState(business.booking_default_barber ?? '')
  const [mode, setMode] = useState(modeOn)
  const [barbers, setBarbers] = useState(initialBarbers)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => { setOrigin(window.location.origin) }, [])
  const link = origin ? `${origin}/book/${business.slug}` : ''

  useEffect(() => {
    if (!link) return
    QRCode.toDataURL(link, { margin: 2, width: 640, color: { dark: '#111111', light: '#ffffff' } }).then(setQr).catch(() => setQr(''))
  }, [link])

  async function save(patch: { online_booking_enabled?: boolean; barbershop_mode?: boolean; show_delay_estimate?: boolean; show_public_queue?: boolean; time_tabs?: boolean; close_popup?: boolean; wa_manual?: boolean; unpaid_days?: number; notif_center?: boolean; auto_reminders?: boolean; fixed_slots?: boolean; rhythm?: Rhythm | null; booking_opens_on?: string | null; move_auto_action?: string; move_auto_minutes?: number; booking_default_barber?: string | null }, key: string) {
    setBusy(key); setMsg(null)
    const { error } = await supabase.from('businesses').update(patch).eq('id', business.id)
    setBusy(null)
    if (error) { setMsg({ kind: 'err', text: S.saveError }); return false }
    setMsg({ kind: 'ok', text: S.saved })
    return true
  }

  async function uploadPhoto(id: string, file: File) {
    setBusy(`photo-${id}`); setMsg(null)
    try {
      const form = new FormData()
      form.append('photo', file)
      const res = await fetch(`/api/employees/${id}/avatar`, { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'error')
      setBarbers((bs) => bs.map((b) => (b.id === id ? { ...b, avatar_url: data.avatar_url } : b)))
      onAvatarChange?.(id, data.avatar_url)
    } catch { setMsg({ kind: 'err', text: S.photoError }) }
    setBusy(null)
  }

  // Regular weekly day off (SPEC 4.20): employees.days_off, 0 = Sunday ... 6 = Saturday.
  async function toggleDayOff(id: string, dow: number) {
    const b = barbers.find((x) => x.id === id)
    if (!b) return
    const current = b.days_off ?? []
    const next = current.includes(dow) ? current.filter((d) => d !== dow) : [...current, dow].sort()
    setBusy(`days-${id}`); setMsg(null)
    const { error } = await supabase.from('employees').update({ days_off: next }).eq('id', id)
    setBusy(null)
    if (error) { setMsg({ kind: 'err', text: S.saveError }); return }
    setBarbers((bs) => bs.map((x) => (x.id === id ? { ...x, days_off: next } : x)))
    onDaysOffChange?.(id, next)
    setMsg({ kind: 'ok', text: S.saved })
  }

  async function removePhoto(id: string) {
    setBusy(`photo-${id}`); setMsg(null)
    try {
      const res = await fetch(`/api/employees/${id}/avatar`, { method: 'DELETE' })
      if (!res.ok) throw new Error('error')
      setBarbers((bs) => bs.map((b) => (b.id === id ? { ...b, avatar_url: null } : b)))
      onAvatarChange?.(id, null)
    } catch { setMsg({ kind: 'err', text: S.photoError }) }
    setBusy(null)
  }

  const modeRow = (
    <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
      <div>
        <div className="text-sm font-medium text-gray-900">{S.mode}</div>
        <p className="text-xs text-gray-500 mt-0.5">{S.modeHint}</p>
      </div>
      <Toggle checked={mode} label={S.mode} disabled={busy === 'mode'} onChange={async (v) => {
        if (await save({ barbershop_mode: v }, 'mode')) { setMode(v); router.refresh() }
      }} />
    </div>
  )

  const status = msg && <p className={`text-xs mt-2 ${msg.kind === 'err' ? 'text-red-600' : 'text-gray-500'}`} role="status">{msg.text}</p>

  // Escape hatch: when the mode is off, only the switch to turn it back on is shown.
  if (!mode || section === 'mode') {
    return <section className="bg-white rounded-xl border border-gray-200 p-5 mb-4">{modeRow}{status}</section>
  }

  if (section === 'barbers') {
    if (barbers.length === 0) return null
    return (
      <section className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="text-sm font-medium text-gray-900">{S.barberLinkTitle}</div>
          <p className="text-xs text-gray-500 mt-0.5 mb-3">{S.barberLinkHint} {S.photoTypes} {fr.absence.daysOffHint}</p>
          <ul className="space-y-4">
            {barbers.map((b) => {
              const url = link ? `${link}?b=${b.id}` : ''
              const uploading = busy === `photo-${b.id}`
              return (
                <li key={b.id}>
                  <div className="flex items-center gap-3">
                  {b.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover bg-gray-100 shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-gray-100 text-gray-500 font-semibold flex items-center justify-center shrink-0">{b.name.trim()[0]?.toUpperCase()}</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-gray-900 truncate">{b.name}</div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                      <label className="text-xs font-medium text-blue-600 hover:underline cursor-pointer">
                        {uploading ? <span className="inline-flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> {S.photoUploading}</span> : (b.avatar_url ? S.changePhoto : S.addPhoto)}
                        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={uploading}
                          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void uploadPhoto(b.id, f) }} />
                      </label>
                      {b.avatar_url && !uploading && (
                        <button type="button" className="text-xs text-gray-500 hover:underline" onClick={() => void removePhoto(b.id)}>{S.removePhoto}</button>
                      )}
                    </div>
                  </div>
                  {url && <CopyButton text={url} />}
                  </div>
                  <div className="mt-2 pl-[60px]">
                    <div className="text-xs text-gray-500 mb-1">{fr.absence.daysOffTitle}</div>
                    <div className="flex gap-1.5" role="group" aria-label={`${fr.absence.daysOffTitle} — ${b.name}`}>
                      {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                        const off = (b.days_off ?? []).includes(dow)
                        const shopClosed = shopClosedDays.includes(dow)
                        return (
                          <button key={dow} type="button" aria-pressed={off} disabled={busy === `days-${b.id}`}
                            aria-label={shopClosed ? `${fr.absence.dayNames[dow]} — ${fr.absence.closedForShop}` : fr.absence.dayNames[dow]}
                            title={shopClosed ? fr.absence.closedForShop : undefined}
                            onClick={() => void toggleDayOff(b.id, dow)}
                            className={`w-9 h-9 rounded-full text-xs font-bold border ${off ? 'bg-gray-900 text-white border-gray-900' : shopClosed ? 'bg-gray-100 text-gray-400 border-dashed border-gray-300 line-through' : 'bg-white text-gray-600 border-gray-300'}`}>
                            {fr.absence.dayLetters[dow]}
                          </button>
                        )
                      })}
                    </div>
                    {shopClosedDays.length > 0 && (
                      <div className="text-[11px] text-gray-400 mt-1">
                        {fr.absence.closedForShop} : {[1, 2, 3, 4, 5, 6, 0].filter((d) => shopClosedDays.includes(d)).map((d) => fr.absence.dayNames[d]).join(', ')}
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          {status}
      </section>
    )
  }

  return (
    <section className="bg-white rounded-xl border border-gray-200 p-5 mb-4">
      <h2 className="font-semibold text-gray-900">{S.cardTitle}</h2>
      <p className="text-sm text-gray-500 mt-1">{S.cardHint}</p>

      <div className="mt-4 flex flex-col sm:flex-row gap-4">
        <div className="flex-1 min-w-0">
          <label className="text-xs font-medium text-gray-500">{S.link}</label>
          <div className="mt-1 flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate rounded-lg bg-gray-50 border border-gray-200 px-3 py-2 text-sm text-gray-800">{link || '…'}</code>
            {link && <CopyButton text={link} />}
          </div>
        </div>
        {qr && (
          <div className="shrink-0 flex sm:flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={S.qr} width={132} height={132} className="rounded-lg border border-gray-200" />
            <a href={qr} download={`qr-${business.slug}.png`} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 hover:underline">
              <Download className="w-4 h-4" /> {S.downloadQr}
            </a>
          </div>
        )}
      </div>

      <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
        <div>
          <div className="text-sm font-medium text-gray-900">{S.onlineBooking}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.onlineBookingHint}</p>
        </div>
        <Toggle checked={online} label={S.onlineBooking} disabled={busy === 'online'} onChange={async (v) => {
          if (await save({ online_booking_enabled: v }, 'online')) setOnline(v)
        }} />
      </div>

      {/* SPEC 4.25: online booking opens on a date (launch announcement). Empty = open now. */}
      {online && (
        <div className="pt-4 mt-4 border-t border-gray-100">
          <div className="text-sm font-medium text-gray-900">{S.opensOn}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.opensOnHint}</p>
          <div className="mt-2 flex items-center gap-2">
            <input type="date" value={opensOn} disabled={busy === 'opens'} aria-label={S.opensOn}
              onChange={async (e) => { const v = e.target.value; if (await save({ booking_opens_on: v || null }, 'opens')) setOpensOn(v) }}
              className="min-h-[44px] border border-gray-300 rounded-lg px-3 text-base bg-white" />
            {opensOn && (
              <button type="button" disabled={busy === 'opens'} className="min-h-[44px] px-3 text-sm text-gray-600 underline"
                onClick={async () => { if (await save({ booking_opens_on: null }, 'opens')) setOpensOn('') }}>{S.opensOnClear}</button>
            )}
          </div>
        </div>
      )}

      {/* SPEC 4.27: barber pre-selected on the booking page (default: the first barber, the owner). */}
      {online && barbers.length > 1 && (
        <div className="pt-4 mt-4 border-t border-gray-100">
          <div className="text-sm font-medium text-gray-900">{S.defaultBarber}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.defaultBarberHint}</p>
          <select value={defaultBarber} disabled={busy === 'defbarber'} aria-label={S.defaultBarber}
            onChange={async (e) => { const v = e.target.value; if (await save({ booking_default_barber: v || null }, 'defbarber')) setDefaultBarber(v) }}
            className="mt-2 w-full min-h-[44px] border border-gray-300 rounded-lg px-3 text-base bg-white">
            <option value="">{S.defaultBarberOwner}</option>
            {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value="any">{S.defaultBarberAny}</option>
          </select>
        </div>
      )}

      {/* SPEC 4.26: one visit a week; a move asked online without an answer gets this choice after this delay. */}
      {online && (
        <div className="pt-4 mt-4 border-t border-gray-100">
          <div className="text-sm font-medium text-gray-900">{S.moveAuto}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.moveAutoHint}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <select value={moveAction} disabled={busy === 'move'} aria-label={S.moveAuto}
              onChange={async (e) => { const v = e.target.value; if (await save({ move_auto_action: v }, 'move')) setMoveAction(v) }}
              className="min-h-[44px] border border-gray-300 rounded-lg px-3 text-base bg-white">
              <option value="accept">{S.moveAutoAccept}</option>
              <option value="refuse">{S.moveAutoRefuse}</option>
            </select>
            <select value={moveMinutes} disabled={busy === 'move'} aria-label={S.moveAutoDelay}
              onChange={async (e) => { const v = Number(e.target.value); if (await save({ move_auto_minutes: v }, 'move')) setMoveMinutes(v) }}
              className="min-h-[44px] border border-gray-300 rounded-lg px-3 text-base bg-white">
              {[30, 60, 120, 240, 720].map((m) => <option key={m} value={m}>{fmt(S.moveAutoAfter, { d: m < 60 ? `${m} min` : `${m / 60} h` })}</option>)}
            </select>
          </div>
        </div>
      )}

      {/* SPEC 4.16: clients see the estimated delay of their appointment today. Off by default. */}
      <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
        <div>
          <div className="text-sm font-medium text-gray-900">{S.delayEstimate}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.delayEstimateHint}</p>
        </div>
        <Toggle checked={showDelay} label={S.delayEstimate} disabled={busy === 'delay'} onChange={async (v) => {
          if (await save({ show_delay_estimate: v }, 'delay')) setShowDelay(v)
        }} />
      </div>

      {/* SPEC 4.21 / 4.30: "Rythme du salon", how online times are offered. Libre = no grid (the old switch off). */}
      <div className="pt-4 mt-4 border-t border-gray-100">
        <div className="text-sm font-medium text-gray-900">{S.rhythmTitle}</div>
        <p className="text-xs text-gray-500 mt-0.5">{S.rhythmHint}</p>
        <div className="mt-2">
          <RhythmTabs value={rhythm} disabled={busy === 'grid'}
            onPick={async (c) => { if (await save(patchFor(c), 'grid')) { setRhythm(c); router.refresh() } }} />
        </div>
      </div>

      {/* SPEC 4.17: public "En ce moment au salon" on the booking page. Off by default. */}
      <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
        <div>
          <div className="text-sm font-medium text-gray-900">{S.publicQueue}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.publicQueueHint}</p>
        </div>
        <Toggle checked={showFloor} label={S.publicQueue} disabled={busy === 'floor'} onChange={async (v) => {
          if (await save({ show_public_queue: v }, 'floor')) setShowFloor(v)
        }} />
      </div>

      {/* SPEC 4.31: times as Matin / Après-midi / Soir tabs on the booking page. Off by default. */}
      <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
        <div>
          <div className="text-sm font-medium text-gray-900">{S.timeTabs}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.timeTabsHint}</p>
        </div>
        <Toggle checked={timeTabs} label={S.timeTabs} disabled={busy === 'tabs'} onChange={async (v) => {
          if (await save({ time_tabs: v }, 'tabs')) setTimeTabs(v)
        }} />
      </div>

      {/* SPEC 4.43: manual WhatsApp messages (ready texts, À confirmer, reminders on the barbers' phones). Off by default. */}
      <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
        <div>
          <div className="text-sm font-medium text-gray-900">{fr.waManual.setting}</div>
          <p className="text-xs text-gray-500 mt-0.5">{fr.waManual.settingHint}</p>
        </div>
        <Toggle checked={waManual} label={fr.waManual.setting} disabled={busy === 'wamanual'} onChange={async (v) => {
          if (await save({ wa_manual: v }, 'wamanual')) setWaManual(v)
        }} />
      </div>

      {/* SPEC 4.32: automatic WhatsApp reminders, only once the shop's WhatsApp Business account is set up. */}
      {business.wa_ready ? (
        <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
          <div>
            <div className="text-sm font-medium text-gray-900">{S.autoReminders}</div>
            <p className="text-xs text-gray-500 mt-0.5">{S.autoRemindersHint}</p>
          </div>
          <Toggle checked={autoRem} label={S.autoReminders} disabled={busy === 'autorem'} onChange={async (v) => {
            if (await save({ auto_reminders: v }, 'autorem')) setAutoRem(v)
          }} />
        </div>
      ) : (
        <p className="pt-4 mt-4 border-t border-gray-100 text-xs text-gray-500">{S.autoRemindersOff}</p>
      )}

      {/* SPEC 4.33: "Ce client a terminé ?" pop-up on Aujourd'hui and the barbers' phones. Off by default. */}
      <div className="flex items-start justify-between gap-4 pt-4 mt-4 border-t border-gray-100">
        <div>
          <div className="text-sm font-medium text-gray-900">{S.closePopup}</div>
          <p className="text-xs text-gray-500 mt-0.5">{S.closePopupHint}</p>
        </div>
        <Toggle checked={closePopup} label={S.closePopup} disabled={busy === 'closepop'} onChange={async (v) => {
          if (await save({ close_popup: v }, 'closepop')) setClosePopup(v)
        }} />
      </div>

      {/* SPEC 4.38: how long a "Terminé, pas encaissé" visit stays in Aujourd'hui before moving to Non encaissés. */}
      <div className="pt-4 mt-4 border-t border-gray-100" id="unpaid-days">
        <div className="text-sm font-medium text-gray-900">{S.unpaidDays}</div>
        <p className="text-xs text-gray-500 mt-0.5">{S.unpaidDaysHint}</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={S.unpaidDays}>
          {UNPAID_DAYS_CHOICES.map((d) => (
            <button key={d} type="button" aria-pressed={unpaidDays === d} disabled={busy === 'unpaid'}
              onClick={async () => { if (d !== unpaidDays && await save({ unpaid_days: d }, 'unpaid')) setUnpaidDays(d) }}
              className={`min-h-[44px] px-4 rounded-full border text-sm font-medium disabled:opacity-50 ${unpaidDays === d ? 'bg-[#0e0e0f] text-white border-[#0e0e0f]' : 'bg-white text-gray-700 border-gray-300'}`}>
              {d === 1 ? S.unpaidDaysOne : fmt(S.unpaidDaysN, { n: d })}
            </button>
          ))}
        </div>
      </div>


      {status}
    </section>
  )
}
