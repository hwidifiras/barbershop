'use client'

// "Annuler la vente" (SPEC 4.23): one database call that undoes the sale, its kridi and the paid mark.
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { fr, fmt } from '@/lib/barbershop-fr'

const R = fr.recettes

export function VoidSaleButton({ id, label }: { id: string; label: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function voidSale() {
    if (!window.confirm(fmt(R.voidConfirm, { sale: label }))) return
    setBusy(true); setError(null)
    const { data, error: err } = await createClient().rpc('void_sale', { p_transaction_id: id })
    setBusy(false)
    if (err || (data !== 'ok' && data !== 'already')) { setError(data === 'kridi_repaid' ? R.voidRepaid : R.voidError); return }
    router.refresh()
  }

  return (
    <div className="mt-1">
      <button type="button" disabled={busy} onClick={() => void voidSale()} className="min-h-[36px] text-sm text-red-600 underline disabled:opacity-50">{R.voidSale}</button>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
