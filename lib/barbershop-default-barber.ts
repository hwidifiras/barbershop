// Barber pre-selected on the public booking page (docs/barbershop-mode/SPEC.md 4.27). Pure; tested in
// tests/unit/barbershop-default-barber.spec.ts.
// Setting: null = the shop's first barber (created at sign-up: the owner), an id = that barber, 'any' = none
// ("Premier disponible"). Returns '' for "Premier disponible".

export function defaultBarberId(setting: string | null | undefined, barbers: { id: string; created_at: string }[]): string {
  if (setting === 'any' || barbers.length === 0) return ''
  if (setting && barbers.some((b) => b.id === setting)) return setting
  return [...barbers].sort((a, b) => a.created_at.localeCompare(b.created_at))[0].id
}
