'use client'

// "Rendre fidèle" on a client's page (SPEC 4.22).
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Repeat } from 'lucide-react'
import { fr } from '@/lib/barbershop-fr'
import { RecurringSheet, type RhythmService } from './recurring-sheet'

export function MakeLoyalButton({ business, client, services, barbers, today }: {
  business: { id: string; name: string }
  client: { id: string; name: string; phone: string | null }
  services: RhythmService[]
  barbers: { id: string; name: string }[]
  today: string
}) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full min-h-[48px] rounded-xl border border-gray-300 bg-white text-sm font-semibold text-gray-900 inline-flex items-center justify-center gap-2">
        <Repeat className="w-4 h-4" /> {fr.recurring.make}
      </button>
      {open && <RecurringSheet business={business} client={client} services={services} barbers={barbers} today={today} onClose={() => setOpen(false)} onSaved={() => router.refresh()} />}
    </>
  )
}
