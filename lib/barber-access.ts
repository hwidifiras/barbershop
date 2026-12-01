// Barber logins (docs/barbershop-mode/SPEC.md 4.24). Pure rules; tests/unit/barber-access.spec.ts.

/** The owner's switches. Everything is off until the owner turns it on. */
export const RIGHT_KEYS = ['manage_bookings', 'see_takings', 'own_absences', 'kridi'] as const
export type RightKey = (typeof RIGHT_KEYS)[number]
export type Rights = Record<RightKey, boolean> & { suspended: boolean }

export function parseRights(value: unknown): Rights {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  return {
    manage_bookings: v.manage_bookings === true,
    see_takings: v.see_takings === true,
    own_absences: v.own_absences === true,
    kridi: v.kridi === true,
    suspended: v.suspended === true,
  }
}

/** Barbers sign in with a name, not an e-mail. Supabase needs an address: this domain never receives mail. */
export const BARBER_EMAIL_DOMAIN = 'equipe.we-discipline.com'

export const normalizeLogin = (raw: string) => raw.trim().toLowerCase()

export const isValidLogin = (raw: string) => /^[a-z0-9][a-z0-9._-]{2,29}$/.test(normalizeLogin(raw))

export const loginToEmail = (login: string) => `${normalizeLogin(login)}@${BARBER_EMAIL_DOMAIN}`

/** What the sign-in form sends to Supabase: an e-mail stays an e-mail, a name becomes the barber address. */
export function signInIdentifier(raw: string): string {
  const v = raw.trim()
  return v.includes('@') ? v : loginToEmail(v)
}
