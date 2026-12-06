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

// Audit fix 8 (SPEC 4.24): Supabase's leaked-password check is a paid feature, so the owner-set barber passwords are
// checked here. A barber login can charge sales and see client phones, so a guessable password is a real risk.
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password12', 'password123', '12345678', '123456789', '1234567890', '123123123', '11111111',
  '00000000', '87654321', '12341234', 'azertyuiop', 'azerty123', 'azerty1234', 'qwertyuiop', 'qwerty123', 'qwerty1234',
  'motdepasse', 'motdepasse1', 'iloveyou', 'abcd1234', 'abc12345', 'admin123', 'welcome1', 'barbier123', 'barber123',
  'coiffeur', 'coiffeur1', 'salon1234', 'tunisie123', 'tunisia123',
])

export type PasswordProblem = 'too_short' | 'too_common' | 'same_as_login' | null

/** Why this password is refused for a barber login, or null when it is fine. */
export function passwordProblem(password: string, login: string, name?: string): PasswordProblem {
  if (password.length < 8) return 'too_short'
  const p = password.trim().toLowerCase()
  const l = normalizeLogin(login)
  const n = (name ?? '').trim().toLowerCase()
  if (COMMON_PASSWORDS.has(p) || /^(.)\1+$/.test(p) || /^\d+$/.test(p)) return 'too_common'
  // The login, the full name or the first name, alone or followed by digits ("yessine2024").
  const own = [l, n, n.split(/\s+/)[0]].filter(w => w.length >= 3)
  const base = p.replace(/\d+$/, '')
  if (own.includes(p) || own.includes(base)) return 'same_as_login'
  return null
}
