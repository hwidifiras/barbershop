'use client'

import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { fr } from '@/lib/barbershop-fr'

export function Blocked() {
  const router = useRouter()
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-bold text-gray-900">{fr.moi.blockedTitle}</h1>
      <p className="text-sm text-gray-600 max-w-xs">{fr.moi.blockedBody}</p>
      <button type="button" className="min-h-[48px] px-5 rounded-xl bg-[#0e0e0f] text-white font-semibold"
        onClick={async () => { await createClient().auth.signOut(); router.push('/login') }}>{fr.moi.signOut}</button>
    </main>
  )
}
