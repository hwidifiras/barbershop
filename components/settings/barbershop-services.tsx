'use client'

// Settings → Services for barbershop mode (docs/barbershop-mode/SPEC.md 4.12): main services and
// supplements, an "online" switch per service, and offers (forfaits). French only.
// The standard Services tab is untouched; settings-tabs.tsx renders this one in barbershop mode.

import { deletionBlocker } from '@/lib/barbershop-delete-guard'
import { useState } from 'react'
import { Pencil, Trash2, Plus, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils'
import { fr, fmt } from '@/lib/barbershop-fr'
import { type RhythmChoice } from '@/lib/barbershop-rhythm'
import { SERVICE_TYPES, fitsType, includesToClean, missingBase, sizesForType, typeFields, typeOf, type ServiceType } from '@/lib/barbershop-service-type'
import { DurationSizes } from '@/components/barbershop/duration-sizes'
import { poseInputError, poseOf } from '@/lib/barbershop-pose'
import { SERVICE_CATEGORIES, categoryLabel, categoryPatch, isCategoryKey } from '@/lib/barbershop-categories'

const S = fr.services
const O = fr.offers

export interface ServiceRow {
  id: string; name: string; description: string | null; price: number; duration_min: number
  category: string | null; category_key?: string | null; is_active: boolean; capacity: number
  kind: string; bookable_alone: boolean; bookable_online: boolean
  includes: string[]; exclusive_group: string | null
  pose_after_min?: number | null; pose_min?: number | null
  hidden_addons?: string[] | null
}
export interface OfferRow {
  id: string; name: string; price: number; service_ids: string[]; barber_ids: string[] | null
  valid_from: string | null; valid_to: string | null; is_active: boolean
}
interface Props {
  businessId: string
  currency: string
  services: ServiceRow[]
  offers: OfferRow[]
  barbers: { id: string; name: string }[]
  /** SPEC 4.30 step C: with a preset, durations are picked from its sizes. */
  rhythm?: RhythmChoice | 'custom'
}

const num = (v: string) => Number(v.replace(',', '.').trim())

function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-gray-900' : 'bg-gray-300'}`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
      {children}
    </button>
  )
}

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gray-900'
const label = 'text-xs font-medium text-gray-500'

export function BarbershopServices({ businessId, currency, services: initServices, offers: initOffers, barbers, rhythm = 'libre' }: Props) {
  const supabase = createClient()
  const money = (n: number) => formatCurrency(n, currency, 'fr-FR')
  const [services, setServices] = useState(initServices)
  const [offers, setOffers] = useState(initOffers)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const nameOf = (id: string) => services.find((s) => s.id === id)?.name ?? '—'

  // ── services ──────────────────────────────────────────────────────────
  const emptySvc = {
    id: '', name: '', description: '', price: '', duration: '30', category: '', type: 'base' as ServiceType,
    includes: [] as string[], groupChoice: '', newGroup: '', more: false,
    // SPEC 4.41: "Avec temps de pose": work / pose / finish, the total is their sum.
    pose: false, poseWork: '15', posePose: '45', poseFinish: '30', hadPose: false,
    // SPEC 4.42: extras not offered online after this main service.
    hidden: [] as string[], hadHidden: false,
  }
  const [svcForm, setSvcForm] = useState<typeof emptySvc | null>(null)
  const [confirmDelSvc, setConfirmDelSvc] = useState<string | null>(null)
  const groups = Array.from(new Set(services.map((s) => s.exclusive_group?.trim()).filter(Boolean))) as string[]
  // Extras that a base service can "include" (never the service being edited itself).
  const supplements = services.filter((s) => s.kind === 'supplement' && s.id !== svcForm?.id)
  const duplicateName = !!svcForm && svcForm.name.trim() !== '' &&
    services.some((s) => s.id !== svcForm.id && s.name.trim().toLowerCase() === svcForm.name.trim().toLowerCase())

  async function saveService() {
    if (!svcForm) return
    setNote(null)
    const name = svcForm.name.trim()
    const price = num(svcForm.price || '0')
    const pw = Math.round(num(svcForm.poseWork || '0')), pp = Math.round(num(svcForm.posePose || '0')), pf = Math.round(num(svcForm.poseFinish || '0'))
    const duration = svcForm.pose ? pw + pp + pf : Math.round(num(svcForm.duration || '0'))
    if (!name) return setMsg(fr.offers.errorName)
    // SPEC 4.39: a category from the fixed list is required (svcForm.category holds its code).
    if (!isCategoryKey(svcForm.category)) return setMsg(S.categoryRequired)
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(duration) || duration < 1) return setMsg(O.errorPrice)
    if (svcForm.pose && poseInputError(pw, pp, pf)) return setMsg(S.poseError)
    // A service with a pose is exempt from the rhythm sizes (its total is work + pose + finish).
    if (!svcForm.pose && !fitsType(rhythm, svcForm.type, duration)) return setMsg(fmt(S.offRhythmHint, { n: duration }))
    setBusy('svc'); setMsg(null)
    const group = svcForm.groupChoice === '__new__' ? svcForm.newGroup.trim() : svcForm.groupChoice
    const fields = typeFields(svcForm.type)
    const row = {
      name, description: svcForm.description.trim() || null, price, duration_min: duration,
      ...categoryPatch(svcForm.category), ...fields,
      // "Inclut déjà" only makes sense on a base service; a group only on an extra.
      includes: fields.kind === 'main' ? svcForm.includes : [],
      exclusive_group: fields.kind === 'supplement' && group ? group : null,
      // Sent only when a pose is set or removed, so shops that never use it save exactly as before.
      ...(svcForm.pose ? { pose_after_min: pw, pose_min: pp } : svcForm.hadPose ? { pose_after_min: null, pose_min: null } : {}),
      // Sent only when used, so shops that never hide an extra save exactly as before.
      ...(fields.kind === 'main' && svcForm.hidden.length ? { hidden_addons: svcForm.hidden } : svcForm.hadHidden ? { hidden_addons: [] } : {}),
    }
    if (svcForm.id) {
      const { data, error } = await supabase.from('services').update(row).eq('id', svcForm.id).select().single()
      if (error || !data) { setMsg(S.saveError); setBusy(null); return }
      let next = services.map((x) => (x.id === data.id ? { ...x, ...data, price: Number(data.price) } : x))
      // SPEC 4.40: an extra that became a base service can't stay "included" in another one.
      const clean = fields.kind === 'main' ? includesToClean(next, data.id) : []
      const cleaned: string[] = []
      for (const c of clean) {
        const { error: e2 } = await supabase.from('services').update({ includes: c.includes }).eq('id', c.id)
        if (!e2) { cleaned.push(c.id); next = next.map((x) => (x.id === c.id ? { ...x, includes: c.includes } : x)) }
      }
      setServices(next); setSvcForm(null)
      if (cleaned.length) setNote(fmt(S.includesCleaned, { names: cleaned.map((id) => next.find((x) => x.id === id)?.name ?? '—').join(', ') }))
      if (cleaned.length < clean.length) setMsg(S.saveError)
    } else {
      const { data, error } = await supabase.from('services').insert({ ...row, business_id: businessId }).select().single()
      if (error || !data) setMsg(S.saveError)
      else { setServices((l) => [...l, { ...data, price: Number(data.price) }]); setSvcForm(null) }
    }
    setBusy(null)
  }

  async function setOnline(id: string, value: boolean) {
    setBusy(`on-${id}`); setMsg(null)
    const { error } = await supabase.from('services').update({ bookable_online: value }).eq('id', id)
    if (error) setMsg(S.saveError)
    else setServices((l) => l.map((x) => (x.id === id ? { ...x, bookable_online: value } : x)))
    setBusy(null)
  }

  async function removeService(id: string) {
    setBusy(`del-${id}`); setMsg(null)
    const blocked = await deletionBlocker(supabase, 'service_id', id)
    if (blocked) { setConfirmDelSvc(null); window.alert(blocked); return }
    const { error } = await supabase.from('services').delete().eq('id', id)
    if (error) setMsg(S.saveError)
    else { setServices((l) => l.filter((x) => x.id !== id)); setConfirmDelSvc(null) }
    setBusy(null)
  }

  // ── offers ────────────────────────────────────────────────────────────
  const emptyOffer = { id: '', name: '', price: '', serviceIds: [] as string[], from: '', to: '', barberIds: [] as string[] }
  const [offerForm, setOfferForm] = useState<typeof emptyOffer | null>(null)
  const [confirmDelOffer, setConfirmDelOffer] = useState<string | null>(null)
  const listTotal = (ids: string[]) => ids.reduce((t, id) => t + Number(services.find((s) => s.id === id)?.price ?? 0), 0)

  function openOffer(o?: OfferRow) {
    setMsg(null)
    setOfferForm(o
      ? { id: o.id, name: o.name, price: String(o.price), serviceIds: o.service_ids, from: o.valid_from ?? '', to: o.valid_to ?? '', barberIds: o.barber_ids ?? [] }
      : { ...emptyOffer })
  }

  function toggleOfferBarber(id: string) {
    setOfferForm((f) => {
      if (!f) return f
      const next = f.barberIds.includes(id) ? f.barberIds.filter((x) => x !== id) : [...f.barberIds, id]
      // every barber ticked = "Tous les barbiers" (stored as null)
      return { ...f, barberIds: next.length === barbers.length ? [] : next }
    })
  }

  async function saveOffer() {
    if (!offerForm) return
    const name = offerForm.name.trim()
    const price = num(offerForm.price || '')
    if (!name) return setMsg(O.errorName)
    if (offerForm.serviceIds.length === 0) return setMsg(O.errorServices)
    if (!Number.isFinite(price) || price < 0 || offerForm.price.trim() === '') return setMsg(O.errorPrice)
    if (offerForm.from && offerForm.to && offerForm.to < offerForm.from) return setMsg(O.errorDates)
    setBusy('offer'); setMsg(null)
    const row = {
      name, price, service_ids: offerForm.serviceIds,
      barber_ids: offerForm.barberIds.length ? offerForm.barberIds : null,
      valid_from: offerForm.from || null, valid_to: offerForm.to || null,
    }
    if (offerForm.id) {
      const { data, error } = await supabase.from('offers').update(row).eq('id', offerForm.id).select().single()
      if (error || !data) setMsg(S.saveError)
      else { setOffers((l) => l.map((x) => (x.id === data.id ? { ...data, price: Number(data.price) } : x))); setOfferForm(null) }
    } else {
      const { data, error } = await supabase.from('offers').insert({ ...row, business_id: businessId }).select().single()
      if (error || !data) setMsg(S.saveError)
      else { setOffers((l) => [...l, { ...data, price: Number(data.price) }]); setOfferForm(null) }
    }
    setBusy(null)
  }

  async function setOfferActive(id: string, value: boolean) {
    setBusy(`oa-${id}`); setMsg(null)
    const { error } = await supabase.from('offers').update({ is_active: value }).eq('id', id)
    if (error) setMsg(S.saveError)
    else setOffers((l) => l.map((x) => (x.id === id ? { ...x, is_active: value } : x)))
    setBusy(null)
  }

  async function removeOffer(id: string) {
    setBusy(`od-${id}`); setMsg(null)
    const { error } = await supabase.from('offers').delete().eq('id', id)
    if (error) setMsg(S.saveError)
    else { setOffers((l) => l.filter((x) => x.id !== id)); setConfirmDelOffer(null) }
    setBusy(null)
  }

  const period = (o: OfferRow) =>
    o.valid_from && o.valid_to ? fmt(O.between, { from: o.valid_from, to: o.valid_to })
      : o.valid_to ? fmt(O.until, { date: o.valid_to }) : o.valid_from ? fmt(O.since, { date: o.valid_from }) : O.always

  return (
    <div className="space-y-6">
      {msg && <p role="alert" className="text-sm rounded-lg border border-red-200 bg-red-50 text-red-700 px-3 py-2">{msg}</p>}
      {note && <p role="status" data-testid="svc-note" className="text-sm rounded-lg border border-gray-200 bg-gray-50 text-gray-700 px-3 py-2">{note}</p>}

      {/* ── Services ─────────────────────────────────────────────── */}
      <section className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">{S.title}</h2>
            <p className="text-sm text-gray-500 mt-1">{S.hint}</p>
          </div>
          {!svcForm && (
            <button type="button" onClick={() => { setMsg(null); setSvcForm({ ...emptySvc }) }}
              className="inline-flex items-center gap-1.5 shrink-0 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800">
              <Plus className="w-4 h-4" /> {S.add}
            </button>
          )}
        </div>

        {svcForm && (
          <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className={label}>{S.name}</label><input className={input} value={svcForm.name} onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })} />{duplicateName && <p className="text-xs text-amber-700 mt-1">{S.duplicateName}</p>}</div>
              <div>
                <label className={label}>{S.category}</label>
                <select className={input} value={svcForm.category} onChange={(e) => setSvcForm({ ...svcForm, category: e.target.value })}>
                  <option value="">{S.categoryPick}</option>
                  {SERVICE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
                {svcForm.id && !isCategoryKey(svcForm.category) && <p className="text-xs text-amber-700 mt-1">{S.categoryToSortHint}</p>}
              </div>
            </div>
            {/* SPEC 4.40: one question instead of Principale / Supplément / Réservable seul. */}
            <div role="radiogroup" aria-label={S.typeTitle}>
              <label className={label}>{S.typeTitle}</label>
              <div className="mt-1 grid gap-2">
                {SERVICE_TYPES.map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={svcForm.type === t} data-testid={`svc-type-${t}`}
                    onClick={() => setSvcForm({ ...svcForm, type: t })}
                    className={`text-left rounded-lg border px-3 py-2 ${svcForm.type === t ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-800'}`}>
                    <div className="text-sm font-semibold">{S.types[t].name}</div>
                    <div className={`text-xs mt-0.5 ${svcForm.type === t ? 'text-gray-200' : 'text-gray-500'}`}>{S.types[t].hint}</div>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className={label}>{S.price}</label><input className={input} inputMode="decimal" value={svcForm.price} onChange={(e) => setSvcForm({ ...svcForm, price: e.target.value })} /></div>
              <div className="sm:col-span-2">
                <label className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-gray-800">{S.poseToggle}</span>
                  <Toggle checked={svcForm.pose} label={S.poseToggle} onChange={(v) => setSvcForm({ ...svcForm, pose: v })} />
                </label>
                <p className="text-xs text-gray-500 mt-1">{S.poseHint}</p>
              </div>
              {svcForm.pose ? (
                <div className="sm:col-span-2" data-testid="svc-pose">
                  <div className="grid grid-cols-3 gap-2">
                    {([['poseWork', S.poseWork], ['posePose', S.posePose], ['poseFinish', S.poseFinish]] as const).map(([k, l]) => (
                      <div key={k}><label className={label}>{l} (min)</label>
                        <input className={input} inputMode="numeric" data-testid={`svc-${k}`} value={svcForm[k]} onChange={(e) => setSvcForm({ ...svcForm, [k]: e.target.value })} /></div>
                    ))}
                  </div>
                  {(() => {
                    const w = Math.round(num(svcForm.poseWork || '0')), p = Math.round(num(svcForm.posePose || '0')), f = Math.round(num(svcForm.poseFinish || '0'))
                    return poseInputError(w, p, f)
                      ? <p className="text-xs text-amber-700 mt-1">{S.poseError}</p>
                      : <p className="text-xs text-gray-500 mt-1" data-testid="svc-pose-total">{fmt(S.poseTotal, { n: w + p + f })}</p>
                  })()}
                </div>
              ) : sizesForType(rhythm, svcForm.type) ? (
                <div className="sm:col-span-2">
                  <label className={label}>{S.duration}</label>
                  <DurationSizes sizes={sizesForType(rhythm, svcForm.type)!} label={S.duration} value={Math.round(num(svcForm.duration || '0'))} onChange={(m) => setSvcForm({ ...svcForm, duration: String(m) })} />
                  {!fitsType(rhythm, svcForm.type, Math.round(num(svcForm.duration || '0')))
                    ? <p className="text-xs text-amber-700 mt-1">{fmt(S.offRhythmHint, { n: svcForm.duration })}</p>
                    : <p className="text-xs text-gray-500 mt-1">{S.sizeHint}</p>}
                </div>
              ) : (
                <div><label className={label}>{S.duration}</label><input className={input} inputMode="numeric" value={svcForm.duration} onChange={(e) => setSvcForm({ ...svcForm, duration: e.target.value })} /></div>
              )}
            </div>
            <div><label className={label}>{S.description}</label><input className={input} value={svcForm.description} onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })} /></div>
            <div>
              <button type="button" aria-expanded={svcForm.more} onClick={() => setSvcForm({ ...svcForm, more: !svcForm.more })}
                className="text-sm font-medium text-gray-600 underline underline-offset-2">{svcForm.more ? S.lessOptions : S.moreOptions}</button>
            </div>
            {svcForm.more && (<>
            {typeFields(svcForm.type).kind === 'main' && (
              <div>
                <label className={label}>{S.includesTitle}</label>
                {supplements.length === 0 ? (
                  <p className="text-xs text-gray-400 mt-1">{S.includesNone}</p>
                ) : (
                  <>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {supplements.map((sp) => (
                        <Chip key={sp.id} on={svcForm.includes.includes(sp.id)}
                          onClick={() => setSvcForm({ ...svcForm, includes: svcForm.includes.includes(sp.id) ? svcForm.includes.filter((x) => x !== sp.id) : [...svcForm.includes, sp.id] })}>
                          {sp.name}
                        </Chip>
                      ))}
                    </div>
                    <p className="text-xs text-gray-400 mt-1">{S.includesHint}</p>
                  </>
                )}
              </div>
            )}
            {typeFields(svcForm.type).kind === 'main' && supplements.some((sp) => !svcForm.includes.includes(sp.id)) && (
              <div data-testid="svc-offered">
                <label className={label}>{S.offeredTitle}</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {supplements.filter((sp) => !svcForm.includes.includes(sp.id)).map((sp) => (
                    <Chip key={sp.id} on={!svcForm.hidden.includes(sp.id)}
                      onClick={() => setSvcForm({ ...svcForm, hidden: svcForm.hidden.includes(sp.id) ? svcForm.hidden.filter((x) => x !== sp.id) : [...svcForm.hidden, sp.id] })}>
                      {sp.name}
                    </Chip>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-1">{S.offeredHint}</p>
              </div>
            )}
            {typeFields(svcForm.type).kind === 'supplement' && (
              <div>
                <label className={label}>{S.groupTitle}</label>
                <select className={input} value={svcForm.groupChoice} onChange={(e) => setSvcForm({ ...svcForm, groupChoice: e.target.value })}>
                  <option value="">{S.groupNone}</option>
                  {groups.map((g) => <option key={g} value={g}>{g}</option>)}
                  <option value="__new__">{S.groupNew}</option>
                </select>
                {svcForm.groupChoice === '__new__' && (
                  <input className={`${input} mt-2`} placeholder={S.groupNewPlaceholder} value={svcForm.newGroup} onChange={(e) => setSvcForm({ ...svcForm, newGroup: e.target.value })} />
                )}
                <p className="text-xs text-gray-400 mt-1">{S.groupHint}</p>
              </div>
            )}
            </>)}
            <div className="flex gap-2 pt-1">
              <button type="button" disabled={busy === 'svc'} onClick={() => void saveService()}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60">
                {busy === 'svc' && <Loader2 className="w-4 h-4 animate-spin" />} {busy === 'svc' ? S.saving : S.save}
              </button>
              <button type="button" onClick={() => setSvcForm(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">{S.cancel}</button>
            </div>
          </div>
        )}

        {services.length === 0 && !svcForm && <p className="text-sm text-gray-500 mt-4">{S.empty}</p>}
        {missingBase(services) && <p data-testid="svc-no-base" className="text-sm rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2 mt-4">{S.noBase}</p>}

        <ul className="mt-4 divide-y divide-gray-100">
          {services.map((s) => (
            <li key={s.id} className="py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-gray-900">{s.name}</span>
                  {typeOf(s) !== 'base' && <span data-testid="svc-type-badge" className="text-[11px] font-semibold rounded-full bg-amber-100 text-amber-800 px-2 py-0.5">{S.types[typeOf(s)].name}</span>}
                  {!isCategoryKey(s.category_key) && <span data-testid="svc-to-sort" className="text-[11px] font-semibold rounded-full bg-orange-100 text-orange-800 px-2 py-0.5">{S.categoryToSort}</span>}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {fmt(S.minutes, { n: s.duration_min })}{poseOf(s) && <span> {fmt(S.poseBadge, { n: poseOf(s)!.len })}</span>}{!poseOf(s) && !fitsType(rhythm, typeOf(s), s.duration_min) && <span className="ml-1 font-semibold text-amber-700">({S.offRhythm})</span>} · {money(Number(s.price))}{isCategoryKey(s.category_key) ? ` · ${categoryLabel(s.category_key)}` : s.category ? ` · ${s.category}` : ''}
                </div>
                {s.kind === 'main' && s.includes.length > 0 && (
                  <div className="text-xs text-gray-500 mt-0.5">{fmt(S.badgeIncludes, { names: s.includes.map((id) => services.find((x) => x.id === id)?.name ?? '—').join(', ') })}</div>
                )}
                {s.kind === 'main' && (s.hidden_addons ?? []).some((id) => services.some((x) => x.id === id)) && (
                  <div className="text-xs text-gray-500 mt-0.5">{fmt(S.badgeHidden, { names: (s.hidden_addons ?? []).map((id) => services.find((x) => x.id === id)?.name).filter(Boolean).join(', ') })}</div>
                )}
                {s.kind === 'supplement' && s.exclusive_group && (
                  <div className="text-xs text-gray-500 mt-0.5">{fmt(S.badgeGroup, { group: s.exclusive_group })}</div>
                )}
                {!s.bookable_online && <div className="text-xs text-gray-400 mt-0.5">{S.onlineOff}</div>}
              </div>
              <div className="flex flex-col items-center gap-0.5 shrink-0">
                <Toggle checked={s.bookable_online} label={`${S.online} — ${s.name}`} disabled={busy === `on-${s.id}`} onChange={(v) => void setOnline(s.id, v)} />
                <span className="text-[10px] text-gray-500">{S.online}</span>
              </div>
              {confirmDelSvc === s.id ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" disabled={busy === `del-${s.id}`} onClick={() => void removeService(s.id)} className="text-xs font-medium text-red-600 hover:underline">{S.yes}</button>
                  <button type="button" onClick={() => setConfirmDelSvc(null)} className="text-xs text-gray-500 hover:underline">{S.cancel}</button>
                </div>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" aria-label={`${S.edit} ${s.name}`} onClick={() => { setMsg(null); setSvcForm({ id: s.id, name: s.name, description: s.description ?? '', price: String(s.price), duration: String(s.duration_min), category: isCategoryKey(s.category_key) ? s.category_key : '', type: typeOf(s), includes: s.includes ?? [], groupChoice: s.exclusive_group ?? '', newGroup: '', more: (s.includes ?? []).length > 0 || !!s.exclusive_group || (s.hidden_addons ?? []).length > 0, hidden: s.hidden_addons ?? [], hadHidden: (s.hidden_addons ?? []).length > 0, ...(() => { const ps = poseOf(s); return ps ? { pose: true, hadPose: true, poseWork: String(ps.after), posePose: String(ps.len), poseFinish: String(ps.final) } : { pose: false, hadPose: false, poseWork: '15', posePose: '45', poseFinish: '30' } })() }) }} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"><Pencil className="w-4 h-4" /></button>
                  <button type="button" aria-label={`${S.remove} ${s.name}`} onClick={() => setConfirmDelSvc(s.id)} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"><Trash2 className="w-4 h-4" /></button>
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-400 mt-2">{S.onlineHint}</p>
      </section>

      {/* ── Offers ───────────────────────────────────────────────── */}
      <section className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">{O.title}</h2>
            <p className="text-sm text-gray-500 mt-1">{O.hint}</p>
          </div>
          {!offerForm && (
            <button type="button" onClick={() => openOffer()} className="inline-flex items-center gap-1.5 shrink-0 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800">
              <Plus className="w-4 h-4" /> {O.add}
            </button>
          )}
        </div>

        {offerForm && (
          <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4 space-y-4">
            <div><label className={label}>{O.name}</label><input className={input} placeholder={O.namePlaceholder} value={offerForm.name} onChange={(e) => setOfferForm({ ...offerForm, name: e.target.value })} /></div>

            <div>
              <label className={label}>{O.services}</label>
              <div className="mt-1 flex flex-wrap gap-2">
                {services.map((s) => (
                  <Chip key={s.id} on={offerForm.serviceIds.includes(s.id)}
                    onClick={() => setOfferForm({ ...offerForm, serviceIds: offerForm.serviceIds.includes(s.id) ? offerForm.serviceIds.filter((x) => x !== s.id) : [...offerForm.serviceIds, s.id] })}>
                    {s.name}
                  </Chip>
                ))}
              </div>
            </div>

            <div>
              <label className={label}>{O.price}</label>
              <div className="flex items-center gap-3">
                <input className={`${input} max-w-[10rem]`} inputMode="decimal" value={offerForm.price} onChange={(e) => setOfferForm({ ...offerForm, price: e.target.value })} />
                {offerForm.serviceIds.length > 0 && <span className="text-sm text-gray-500">{fmt(O.instead, { price: money(listTotal(offerForm.serviceIds)) })}</span>}
              </div>
            </div>

            <div>
              <label className={label}>{O.period}</label>
              <div className="grid grid-cols-2 gap-3 max-w-sm">
                <div><span className="text-[11px] text-gray-500">{O.from}</span><input type="date" className={input} value={offerForm.from} onChange={(e) => setOfferForm({ ...offerForm, from: e.target.value })} /></div>
                <div><span className="text-[11px] text-gray-500">{O.to}</span><input type="date" className={input} value={offerForm.to} onChange={(e) => setOfferForm({ ...offerForm, to: e.target.value })} /></div>
              </div>
              <p className="text-xs text-gray-400 mt-1">{O.periodHint}</p>
            </div>

            {barbers.length > 1 && (
              <div>
                <label className={label}>{O.barbers}</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <Chip on={offerForm.barberIds.length === 0} onClick={() => setOfferForm({ ...offerForm, barberIds: [] })}>{O.allBarbers}</Chip>
                  {barbers.map((b) => <Chip key={b.id} on={offerForm.barberIds.includes(b.id)} onClick={() => toggleOfferBarber(b.id)}>{b.name}</Chip>)}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button type="button" disabled={busy === 'offer'} onClick={() => void saveOffer()}
                className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60">
                {busy === 'offer' && <Loader2 className="w-4 h-4 animate-spin" />} {busy === 'offer' ? S.saving : S.save}
              </button>
              <button type="button" onClick={() => setOfferForm(null)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">{S.cancel}</button>
            </div>
          </div>
        )}

        {offers.length === 0 && !offerForm && <p className="text-sm text-gray-500 mt-4">{O.empty}</p>}

        <ul className="mt-4 divide-y divide-gray-100">
          {offers.map((o) => {
            const list = listTotal(o.service_ids)
            const who = o.barber_ids && o.barber_ids.length ? o.barber_ids.map((id) => barbers.find((b) => b.id === id)?.name ?? '—').join(', ') : O.allBarbers
            return (
              <li key={o.id} className="py-3 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-gray-900">{o.name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{o.service_ids.map(nameOf).join(' + ')}</div>
                  <div className="text-xs mt-0.5">
                    {list > o.price && <span className="text-gray-400 line-through mr-2">{money(list)}</span>}
                    <span className="font-semibold text-gray-900">{money(Number(o.price))}</span>
                    <span className="text-gray-500"> · {period(o)} · {who}</span>
                  </div>
                </div>
                <div className="flex flex-col items-center gap-0.5 shrink-0">
                  <Toggle checked={o.is_active} label={`${O.active} — ${o.name}`} disabled={busy === `oa-${o.id}`} onChange={(v) => void setOfferActive(o.id, v)} />
                  <span className="text-[10px] text-gray-500">{o.is_active ? O.active : O.inactive}</span>
                </div>
                {confirmDelOffer === o.id ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button type="button" disabled={busy === `od-${o.id}`} onClick={() => void removeOffer(o.id)} className="text-xs font-medium text-red-600 hover:underline">{S.yes}</button>
                    <button type="button" onClick={() => setConfirmDelOffer(null)} className="text-xs text-gray-500 hover:underline">{S.cancel}</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" aria-label={`${S.edit} ${o.name}`} onClick={() => openOffer(o)} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"><Pencil className="w-4 h-4" /></button>
                    <button type="button" aria-label={`${S.remove} ${o.name}`} onClick={() => setConfirmDelOffer(o.id)} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100"><Trash2 className="w-4 h-4" /></button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
