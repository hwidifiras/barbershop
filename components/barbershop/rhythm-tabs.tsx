'use client'

// "Rythme du salon" (docs/barbershop-mode/SPEC.md 4.30): four tabs (1 heure / 30 min / 20 min / Libre), the
// description of the picked one and an example morning. Used in Settings → Salon and in the first setup.

import { fr } from '@/lib/barbershop-fr'
import { RHYTHM_CHOICES, RHYTHM_PRESETS, type RhythmChoice } from '@/lib/barbershop-rhythm'
import { gridExample } from '@/lib/barbershop-grid'

const S = fr.settings

export function RhythmTabs({ value, onPick, disabled }: {
  value: RhythmChoice | 'custom'
  onPick: (choice: RhythmChoice) => void
  disabled?: boolean
}) {
  return (
    <div>
      <div role="radiogroup" aria-label={S.rhythmTitle} className="grid grid-cols-4 gap-1 rounded-xl bg-gray-100 p-1">
        {RHYTHM_CHOICES.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={value === c} disabled={disabled}
            onClick={() => { if (c !== value) onPick(c) }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold disabled:opacity-60 ${value === c ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>
            {S[`rhythm_${c}`]}
          </button>
        ))}
      </div>
      {value === 'custom' ? (
        <p className="text-xs text-gray-600 mt-2">{S.rhythmCustom}</p>
      ) : (
        <div className="mt-2 rounded-lg bg-gray-50 border border-gray-100 p-3 text-xs text-gray-600 space-y-1.5">
          <p>{S[`rhythmDesc_${value}`]}</p>
          {value !== 'libre' && (
            <div>
              <div className="font-medium text-gray-700">{S.rhythmExample}</div>
              <div>{S.rhythmExCut} : {gridExample(RHYTHM_PRESETS[value], 45).join(' · ')}…</div>
              <div>{S.rhythmExShort} : {gridExample(RHYTHM_PRESETS[value], 15).join(' · ')}…</div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
