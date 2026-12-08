'use client'

// "Déjà traité : …" note on the page a tapped notification opened (docs/barbershop-mode/SPEC.md 4.35).
// /n/<id> adds ?done=<code> when the thing was already handled; this shows it once and removes it from the
// address, so a reload or a shared link does not show it again.

import { useEffect, useState } from 'react'
import { Info, X } from 'lucide-react'
import { fr } from '@/lib/barbershop-fr'
import { isNoticeCode, type NoticeCode } from '@/lib/barbershop-events'

const E = fr.push.events

export function DoneNotice({ dark = false }: { dark?: boolean } = {}) {
  const [code, setCode] = useState<NoticeCode | null>(null)

  useEffect(() => {
    const url = new URL(window.location.href)
    const c = url.searchParams.get('done')
    if (!isNoticeCode(c)) return
    url.searchParams.delete('done')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    const t = setTimeout(() => setCode(c), 0)
    return () => clearTimeout(t)
  }, [])

  if (!code) return null
  return (
    <div role="status" className={`mx-4 mt-3 md:mx-6 rounded-lg border px-3 py-2.5 text-sm flex items-start gap-2 ${dark ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-blue-200 bg-blue-50 text-blue-950'}`}>
      <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
      <span className="flex-1">{E.notice[code]}</span>
      <button type="button" onClick={() => setCode(null)} aria-label={fr.push.bell.close} className="p-1 -m-1"><X className="w-4 h-4" /></button>
    </div>
  )
}
