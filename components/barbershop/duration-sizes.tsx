'use client'

// Step C of the shop rhythm (docs/barbershop-mode/SPEC.md 4.30): a service duration picked from the rhythm's
// sizes (Court 15 / Soin 30 / Long 45 in "1 heure"; 1, 2 or 3 slots in 30 / 20 min) instead of typed.

import { fr, fmt } from '@/lib/barbershop-fr'

const S = fr.services

function sizeName(sizes: number[], i: number): string {
  if (sizes[0] === 15 && sizes.length === 3 && sizes[2] === 45) return [S.sizeShort, S.sizeCare, S.sizeLong][i]
  return i === 0 ? '' : fmt(S.sizeSlots, { n: i + 1 })
}

export function DurationSizes({ sizes, value, onChange, label }: {
  sizes: number[]; value: number; onChange: (min: number) => void; label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-1 flex flex-wrap gap-2">
      {sizes.map((m, i) => {
        const name = sizeName(sizes, i)
        return (
          <button key={m} type="button" role="radio" aria-checked={value === m} onClick={() => onChange(m)}
            className={`min-h-[44px] rounded-lg border px-3 text-sm font-medium ${value === m ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700'}`}>
            {name ? `${name} · ` : ''}{fmt(S.minutes, { n: m })}
          </button>
        )
      })}
    </div>
  )
}
