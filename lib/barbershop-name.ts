// Short barber names for tight phone rows (Agenda chips): first word in full, then the initials of the
// other words. "Firas Houidi" -> "Firas H", "Mohamed Amine kassis" -> "Mohamed AK". Tests:
// tests/unit/barbershop-name.spec.ts
export function shortName(full: string): string {
  const words = full.trim().split(/\s+/).filter(Boolean)
  if (words.length <= 1) return words[0] ?? ''
  const initials = words.slice(1).map((w) => w.charAt(0).toLocaleUpperCase('fr-FR')).join('')
  return `${words[0]} ${initials}`
}
