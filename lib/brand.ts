// The product's public identity. LICENSE keeps the original open-source notice, as MIT requires.
export const BRAND = 'H J’aime'
export const MAKER = 'We Discipline'
export const COMPANY = 'Cloud SoluSoft'
/** The official WhatsApp number (owner's decision 2026-12-09): every WhatsApp link goes here. */
export const WHATSAPP_PHONE = '+216 58 874 825'
export const WHATSAPP_LINK = 'https://wa.me/21658874825'
/** Numbers for phone calls: both are shown, each one taps to call. */
export const CALL_PHONES = [
  { label: '+216 58 874 825', href: 'tel:+21658874825' },
  { label: '+216 26 19 22 19', href: 'tel:+21626192219' },
] as const
export const SITE_URL = 'https://www.we-discipline.com'
/** Company details shown on the legal pages (/mentions-legales, /privacy, /terms, /cookies, /dpa). An empty value is simply not shown:
 *  the owner fills them (never invented). */
export const LEGAL = {
  /** Public contact e-mail for privacy requests (also given to Google). */
  email: 'contact@csolusoft.com',
  /** Legal form, e.g. "SUARL". */
  form: 'SARL',
  /** Registered address. */
  address: 'Route de Mahdia km 3, Immeuble Amal, Sfax, Tunisie',
  /** Matricule fiscal (owner, 2026-12-12). */
  rne: '1954894LAM000',
} as const
export const TAGLINE = 'Agenda, caisse et clients pour barbiers'
export const DESCRIPTION = 'H J’aime by We Discipline : réservation en ligne, agenda, caisse, kridi et clients fidèles pour les salons de coiffure et barbiers.'

/** WhatsApp link from the booking page footer: a barber who sees a shop's page can ask for the same app.
 *  The message names the shop, so the owner knows where the contact came from. */
export function makerWhatsAppLink(shopName: string): string {
  const shop = shopName.trim().slice(0, 80)
  const text = shop
    ? `Bonjour, j'ai vu la page de réservation de ${shop}. Je veux ${BRAND} pour mon salon.`
    : `Bonjour, je veux ${BRAND} pour mon salon.`
  return `${WHATSAPP_LINK}?text=${encodeURIComponent(text)}`
}
