'use client'

// Réglages → Notifications → WhatsApp: messages to clients (docs/barbershop-mode/SPEC.md 4.36). Owner only.
// Loads its own state from the server (whatsapp-actions.ts); the token and the app secret are never sent back.

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Loader2 } from 'lucide-react'
import { fr, fmt } from '@/lib/barbershop-fr'
import {
  DAILY_MAX_CHOICES, DELAY_CHOICES, GRACE_CHOICES, MIN_VISITS_CHOICES, REMINDER_HOURS, USD_TND, WA_TEMPLATES, WA_TEMPLATE_TEXT,
  applyPreset, presetOf, type WaKind, type WaPreset, type WaSettings,
} from '@/lib/barbershop-wa'
import {
  checkWaConnection, loadWa, resumeWa, runWaNow, saveWa, saveWaConnection, sendWaTest, type WaState,
} from './whatsapp-actions'

const W = fr.wa

function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-gray-900' : 'bg-gray-300'}`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  )
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false)
  return (
    <div>
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className="flex gap-2">
        <code className="flex-1 min-w-0 truncate rounded-lg bg-gray-50 border border-gray-200 px-2 py-2 text-xs">{value}</code>
        <button type="button" aria-label="Copier" onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500) } catch { /* blocked */ } }}
          className="shrink-0 rounded-lg border border-gray-300 px-3 text-sm">{done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
      </div>
    </div>
  )
}

const errText = (e: string) => W.errors[e] ?? e
const select = 'rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm'

export function WhatsAppCard() {
  const [st, setSt] = useState<WaState | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [conn, setConn] = useState({ phoneNumberId: '', accessToken: '', appSecret: '' })
  const [openConn, setOpenConn] = useState(false)
  const [test, setTest] = useState<{ phone: string; kind: WaKind }>({ phone: '', kind: 'test' })

  const refresh = useCallback(async () => {
    const r = await loadWa()
    if (!r.ok) { setErr(errText(r.error)); return }
    setErr(null)
    setSt(r)
  }, [])
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t) }, [refresh])

  async function act<T extends { ok: boolean }>(key: string, fn: () => Promise<T>, after?: (r: T) => void) {
    setBusy(key); setNote(null)
    try {
      const r = await fn()
      if (!r.ok) setNote(errText((r as unknown as { error: string }).error))
      else after?.(r)
      await refresh()
    } finally { setBusy(null) }
  }

  if (err) return <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm text-gray-500"><h2 className="font-semibold text-gray-900 mb-1">{W.title}</h2>{err}</div>
  if (!st) return <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />{W.title}</div>

  const s = st.settings
  const setS = (patch: Partial<WaSettings>) => act('settings', () => saveWa({ settings: patch }))
  const preset = presetOf(s)
  const q = W.quality[st.quality ?? 'UNKNOWN'] ?? W.quality.UNKNOWN
  const share = Math.min(1, st.usage.budgetShare)
  const total = st.usage.utility + st.usage.marketing

  const kindRow = (key: 'confirm' | 'move' | 'cancel' | 'reminder' | 'delay' | 'comeback', extra?: React.ReactNode) => (
    <div className="py-3 border-t border-gray-100 first:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-gray-900">{W.kinds[key]}</div>
          <div className="text-xs text-gray-500">{W.kindHints[key]}</div>
        </div>
        <Toggle checked={s[key]} label={W.kinds[key]} disabled={!!busy} onChange={(v) => void setS({ [key]: v } as Partial<WaSettings>)} />
      </div>
      {s[key] && extra && <div className="mt-2 flex flex-wrap gap-2">{extra}</div>}
    </div>
  )

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-6 space-y-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-semibold text-gray-900">{W.title}</h2>
          <span className={`text-xs font-medium rounded-full px-2 py-0.5 ${st.connected ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
            {st.connected ? fmt(W.connectedQuality, { q }) : W.notConnected}
          </span>
        </div>
        <p className="text-sm text-gray-500 mt-1">{W.intro}</p>
      </div>

      {note && <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-sm text-amber-900">{note}</div>}

      {st.pause && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-3 text-sm text-red-900 space-y-2">
          <div className="font-semibold">{W.paused[st.pause]}</div>
          {st.pauseReason && <div className="text-xs">{fmt(W.pauseReason, { r: st.pauseReason })}</div>}
          <button type="button" disabled={!!busy} onClick={() => { if (window.confirm(W.resumeConfirm)) void act('resume', resumeWa) }}
            className="min-h-[40px] rounded-lg bg-red-700 px-4 text-sm font-medium text-white disabled:opacity-50">{W.resume}</button>
        </div>
      )}

      {/* Connection */}
      <div className="rounded-lg border border-gray-200">
        <button type="button" onClick={() => setOpenConn((v) => !v)} className="w-full flex items-center justify-between px-3 py-3 text-sm font-medium text-gray-900">
          {W.connection}<span className="text-gray-400">{openConn || !st.connected ? '▾' : '▸'}</span>
        </button>
        {(openConn || !st.connected) && (
          <div className="px-3 pb-3 space-y-3">
            <p className="text-xs text-gray-500">{W.connectionHint}</p>
            <label className="block text-xs text-gray-600">{W.phoneNumberId}
              <input inputMode="numeric" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder={st.phoneNumberId ?? ''}
                value={conn.phoneNumberId} onChange={(e) => setConn({ ...conn, phoneNumberId: e.target.value })} />
            </label>
            <label className="block text-xs text-gray-600">{W.token} {st.hasToken && <span className="text-green-700">· {W.saved}</span>}
              <input type="password" autoComplete="off" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder={st.hasToken ? W.keepSaved : ''}
                value={conn.accessToken} onChange={(e) => setConn({ ...conn, accessToken: e.target.value })} />
            </label>
            <label className="block text-xs text-gray-600">{W.secret} {st.hasSecret && <span className="text-green-700">· {W.saved}</span>}
              <input type="password" autoComplete="off" className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder={st.hasSecret ? W.keepSaved : ''}
                value={conn.appSecret} onChange={(e) => setConn({ ...conn, appSecret: e.target.value })} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => void act('conn', () => saveWaConnection(conn), () => setConn({ phoneNumberId: '', accessToken: '', appSecret: '' }))}
                className="min-h-[40px] rounded-lg bg-gray-900 px-4 text-sm font-medium text-white disabled:opacity-50">{busy === 'conn' ? '…' : W.save}</button>
              {st.connected && <button type="button" disabled={!!busy} onClick={() => void act('check', checkWaConnection, (r) => {
                const i = r as unknown as { name: string | null; number: string | null; quality: string | null }
                setNote(fmt(W.checkOk, { name: i.name ?? '?', number: i.number ?? '?', q: W.quality[i.quality ?? 'UNKNOWN'] ?? '?' }))
              })} className="min-h-[40px] rounded-lg border border-gray-300 px-4 text-sm font-medium disabled:opacity-50">{busy === 'check' ? '…' : W.check}</button>}
            </div>
            {st.verifyToken && <>
              <CopyLine label={W.webhook} value={st.webhookUrl} />
              <CopyLine label={W.verifyToken} value={st.verifyToken} />
              <p className="text-xs text-gray-500">{W.webhookHint}</p>
            </>}
          </div>
        )}
      </div>

      {/* Main switch */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-semibold text-gray-900">{W.mainSwitch}</div>
          {!st.connected && <div className="text-xs text-gray-500">{W.mainSwitchOff}</div>}
        </div>
        <Toggle checked={st.enabled} label={W.mainSwitch} disabled={!!busy || (!st.connected && !st.enabled)} onChange={(v) => void act('enabled', () => saveWa({ enabled: v }))} />
      </div>

      {/* Modes */}
      <div>
        <div className="text-xs font-medium text-gray-500 mb-2">{W.modes}{preset === null && ` · ${W.custom}`}</div>
        <div className="grid grid-cols-3 gap-2">
          {(['essentiel', 'complet', 'marketing'] as WaPreset[]).map((p) => (
            <button key={p} type="button" disabled={!!busy} onClick={() => void setS(applyPreset(s, p))}
              className={`min-h-[44px] rounded-lg border px-2 text-sm font-medium ${preset === p ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 text-gray-700'}`}>{W.preset[p]}</button>
          ))}
        </div>
        {preset && <p className="text-xs text-gray-500 mt-1">{W.presetHint[preset]}</p>}
      </div>

      {/* Per message */}
      <div>
        {kindRow('confirm')}
        {kindRow('move')}
        {kindRow('cancel')}
        {kindRow('reminder', (
          <select className={select} value={s.reminderHours} onChange={(e) => void setS({ reminderHours: Number(e.target.value) })}>
            {REMINDER_HOURS.map((h) => <option key={h} value={h}>{W.reminderHours[h]}</option>)}
          </select>
        ))}
        {kindRow('delay', (
          <select className={select} value={s.delayMin} onChange={(e) => void setS({ delayMin: Number(e.target.value) })}>
            {DELAY_CHOICES.map((n) => <option key={n} value={n}>{fmt(W.delayMin, { n })}</option>)}
          </select>
        ))}
        {kindRow('comeback', <>
          <select className={select} value={s.comebackGraceDays} onChange={(e) => void setS({ comebackGraceDays: Number(e.target.value) })}>
            {GRACE_CHOICES.map((n) => <option key={n} value={n}>{fmt(W.graceDays, { n })}</option>)}
          </select>
          <select className={select} value={s.comebackMinVisits} onChange={(e) => void setS({ comebackMinVisits: Number(e.target.value) })}>
            {MIN_VISITS_CHOICES.map((n) => <option key={n} value={n}>{fmt(W.minVisits, { n })}</option>)}
          </select>
          <select className={select} value={s.marketingDailyMax} onChange={(e) => void setS({ marketingDailyMax: Number(e.target.value) })}>
            {DAILY_MAX_CHOICES.map((n) => <option key={n} value={n}>{fmt(W.dailyMax, { n })}</option>)}
          </select>
        </>)}
      </div>

      {/* Usage and budget */}
      <div className="rounded-lg bg-gray-50 p-3 space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-gray-900">{W.usage}</span>
          <label className="flex items-center gap-1 text-xs text-gray-600">{W.budget}
            <input type="number" min={0} max={1000} step={1} defaultValue={s.budgetUsd} key={s.budgetUsd}
              onBlur={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v !== s.budgetUsd) void setS({ budgetUsd: v }) }}
              className="w-16 rounded border border-gray-300 px-1 py-0.5 text-right text-sm" /> $
          </label>
        </div>
        <div className="h-3 rounded-full bg-gray-200 overflow-hidden" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
          <div className={`h-full ${share >= 1 ? 'bg-red-600' : share >= 0.8 ? 'bg-amber-500' : 'bg-green-600'}`} style={{ width: `${Math.max(2, share * 100)}%` }} />
        </div>
        <div className="text-sm text-gray-800">{fmt(W.usageLine, { n: total, usd: st.usage.costUsd.toFixed(2), tnd: (st.usage.costUsd * USD_TND).toFixed(1) })}</div>
        <div className="text-xs text-gray-500">{fmt(W.usageSplit, { u: st.usage.utility, m: st.usage.marketing, f: st.usage.failed })}</div>
        {Object.keys(st.usage.byKind).length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(st.usage.byKind).map(([k, n]) => <span key={k} className="rounded-full bg-white border border-gray-200 px-2 py-0.5 text-xs">{W.perKind[k] ?? k} · {n}</span>)}
          </div>
        )}
        <p className="text-xs text-gray-500">{W.budgetHint}</p>
        <p className="text-xs text-gray-400">{fmt(W.priceNote, { u: s.priceUtility, m: s.priceMarketing })}</p>
      </div>

      {/* Protection */}
      <div>
        <div className="text-sm font-semibold text-gray-900 mb-1">{W.protection}</div>
        <ul className="text-xs text-gray-600 space-y-1 list-disc pl-4">
          {W.protectionLines.map((l) => <li key={l}>{fmt(l, { from: s.sendFromHour, until: s.sendUntilHour })}</li>)}
        </ul>
        <p className="text-xs text-gray-500 mt-2">{W.clients} : {fmt(W.clientsLine, { u: st.optins.utility, m: st.optins.marketing, x: st.optins.unreachable, s: st.optins.stopped })}</p>
      </div>

      {/* Test + run now */}
      {st.connected && (
        <div className="rounded-lg border border-gray-200 p-3 space-y-2">
          <div className="text-sm font-semibold text-gray-900">{W.test}</div>
          <p className="text-xs text-gray-500">{W.testHint}</p>
          <div className="flex flex-wrap gap-2">
            <input inputMode="tel" placeholder={W.testPhone} value={test.phone} onChange={(e) => setTest({ ...test, phone: e.target.value })}
              className="flex-1 min-w-[140px] rounded-lg border border-gray-300 px-3 py-2 text-sm" />
            <select className={select} value={test.kind} onChange={(e) => setTest({ ...test, kind: e.target.value as WaKind })}>
              <option value="test">{W.testHello}</option>
              {(Object.keys(WA_TEMPLATES) as WaKind[]).map((k) => <option key={k} value={k}>{W.perKind[k]} ({WA_TEMPLATES[k as keyof typeof WA_TEMPLATES]})</option>)}
            </select>
            <button type="button" disabled={!!busy || !test.phone.trim()} onClick={() => void act('test', () => sendWaTest(test), () => setNote(W.testSent))}
              className="min-h-[40px] rounded-lg bg-gray-900 px-4 text-sm font-medium text-white disabled:opacity-50">{busy === 'test' ? '…' : W.testSend}</button>
          </div>
          {st.enabled && (
            <button type="button" disabled={!!busy} onClick={() => void act('run', runWaNow, (r) => {
              const x = r as unknown as { sent: number; failed: number; skipped: number }
              setNote(fmt(W.runResult, { s: x.sent, f: x.failed, k: x.skipped }))
            })} className="min-h-[40px] rounded-lg border border-gray-300 px-4 text-sm font-medium disabled:opacity-50">{busy === 'run' ? '…' : W.runNow}</button>
          )}
        </div>
      )}

      {/* Recent */}
      <div>
        <div className="text-sm font-semibold text-gray-900 mb-1">{W.recent}</div>
        {st.recent.length === 0 ? <p className="text-xs text-gray-500">{W.recentEmpty}</p> : (
          <ul className="divide-y divide-gray-100">
            {st.recent.map((m) => (
              <li key={m.id} className="py-2 flex items-start justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate text-gray-900">{W.perKind[m.kind] ?? m.kind}{m.client ? ` · ${m.client}` : ''}</div>
                  <div className="text-xs text-gray-400">{new Date(m.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    {m.status === 'failed' && m.error ? ` · ${m.error_code ?? ''} ${m.error}` : ''}</div>
                </div>
                <span className={`shrink-0 text-xs ${m.status === 'failed' ? 'text-red-600' : m.status === 'read' || m.status === 'delivered' ? 'text-green-700' : 'text-gray-500'}`}>{W.status[m.status] ?? m.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Templates to create */}
      <details className="text-xs text-gray-600">
        <summary className="cursor-pointer font-medium text-gray-700">{W.templates}</summary>
        <ul className="mt-2 space-y-2">
          {(Object.keys(WA_TEMPLATES) as (keyof typeof WA_TEMPLATES)[]).map((k) => (
            <li key={k}><code className="font-semibold">{WA_TEMPLATES[k]}</code>{k === 'comeback' ? ' (Marketing)' : ''}<br />{WA_TEMPLATE_TEXT[k]}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}
