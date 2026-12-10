'use client'

// Step C of the shop rhythm (docs/barbershop-mode/SPEC.md 4.30): a service duration picked from the rhythm's
// sizes (Court 15 / Soin 30 / Long 45 in "1 heure"; 1, 2 or 3 slots in 30 / 20 min) instead of typed.

import { fr, fmt } from '@/lib/barbershop-fr'

const S = fr.services

function sizeName(sizes: number[], i: number): string {
  if (sizes[0] === 15 && sizes.length === 3 && sizes[2] === 45) return [S.sizeShort, S.sizeCare, S.sizeLong][i]
  // SPEC 4.40: an extra gets 15 min in front of the slot sizes (15 / 30 / 60 / 90): "Court", then 1, 2, 3 slots.
  const extra = sizes[0] === 15 && sizes.length === 4 ? 1 : 0
  if (i < extra) return S.sizeShort
  const j = i - extra
  return j === 0 ? '' : fmt(S.sizeSlots, { n: j + 1 })
}

export { sizeName }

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
