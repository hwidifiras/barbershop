'use client'

// Settings → Barbiers: the owner creates, limits, suspends and deletes barber logins (SPEC 4.24).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBarberAccess, deleteBarberAccess, resetBarberPassword, setBarberRights, type AccessResult } from '@/app/(dashboard)/settings/access-actions'
import { parseRights, RIGHT_KEYS } from '@/lib/barber-access'
import { fr, fmt } from '@/lib/barbershop-fr'

const A = fr.access

export interface AccessBarber { id: string; name: string; user_id?: string | null; access_login?: string | null; access_rights?: unknown }

export function BarberAccessCard({ barbers }: { barbers: AccessBarber[] }) {
  // The owner's own row (a login but no barber identifier) is not listed.
  const list = barbers.filter((b) => !(b.user_id && !b.access_login))
  if (list.length === 0) return null
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-gray-900">{A.title}</h2>
        <p className="text-xs text-gray-500 mt-0.5">{A.hint}</p>
      </div>
      {list.map((b) => <Row key={b.id} barber={b} />)}
    </div>
  )
}

function Row({ barber }: { barber: AccessBarber }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const rights = parseRights(barber.access_rights)

  async function run(action: () => Promise<AccessResult>, done?: string) {
    setBusy(true); setMessage(null)
    const r = await action().catch(() => ({ ok: false as const, error: 'failed' as const }))
    setBusy(false)
    if (!r.ok) { setMessage({ ok: false, text: A.errors[r.error] }); return }
    setPassword('')
    if (done) setMessage({ ok: true, text: done })
    router.refresh()
  }

  const field = 'w-full min-h-[44px] border border-gray-300 rounded-lg px-3 text-base'
  const btn = 'min-h-[44px] px-4 rounded-lg text-sm font-semibold disabled:opacity-50'

  return (
    <div className="border-t border-gray-100 pt-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-gray-900 truncate">{barber.name}</div>
          {barber.access_login && (
            <div className="text-xs text-gray-500">{fmt(A.connected, { login: barber.access_login })}{rights.suspended ? ` · ${A.suspendedBadge}` : ''}</div>
          )}
        </div>
        {!barber.access_login && <button type="button" onClick={() => setOpen((o) => !o)} className={`${btn} border border-gray-300 text-gray-800`}>{A.give}</button>}
      </div>

      {!barber.access_login && open && (
        <div className="mt-2 space-y-2">
          <input className={field} placeholder={A.login} value={login} autoCapitalize="none" autoCorrect="off" onChange={(e) => setLogin(e.target.value)} />
          <input className={field} placeholder={A.password} value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
          <button type="button" disabled={busy} className={`${btn} bg-[#0e0e0f] text-white w-full`}
            onClick={() => void run(() => createBarberAccess(barber.id, login, password), fmt(A.created, { url: `${window.location.origin}/login`, login: login.trim().toLowerCase() }))}>
            {A.create}
          </button>
        </div>
      )}

      {barber.access_login && (
        <div className="mt-2 space-y-2">
          {RIGHT_KEYS.map((k) => (
            <label key={k} className="flex items-center justify-between gap-3 min-h-[40px]">
              <span className="text-sm text-gray-800">{A.rights[k]}</span>
              <input type="checkbox" className="w-6 h-6" disabled={busy} checked={rights[k]}
                onChange={(e) => void run(() => setBarberRights(barber.id, { ...rights, [k]: e.target.checked }))} />
            </label>
          ))}
          <div className="flex gap-2">
            <input className={field} placeholder={A.newPassword} value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
            <button type="button" disabled={busy || !password} className={`${btn} shrink-0 border border-gray-300 text-gray-800`}
              onClick={() => void run(() => resetBarberPassword(barber.id, password), A.resetDone)}>{A.reset}</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} className={`${btn} border border-gray-300 text-gray-800`}
              onClick={() => void run(() => setBarberRights(barber.id, { ...rights, suspended: !rights.suspended }))}>{rights.suspended ? A.resume : A.suspend}</button>
            <button type="button" disabled={busy} className={`${btn} text-red-600 bg-red-50`}
              onClick={() => { if (window.confirm(fmt(A.removeConfirm, { name: barber.name }))) void run(() => deleteBarberAccess(barber.id)) }}>{A.remove}</button>
          </div>
        </div>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`mt-2 text-sm ${message.ok ? 'text-green-700' : 'text-red-600'}`}>{message.text}</p>}
    </div>
  )
}
