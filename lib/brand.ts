// The product's public identity. LICENSE keeps the original open-source notice, as MIT requires.
export const BRAND = 'H J’aime'
export const MAKER = 'We Discipline'
export const COMPANY = 'Cloud SoluSoft'
export const CONTACT_PHONE = '+216 26 19 22 19'
export const CONTACT_WHATSAPP = 'https://wa.me/21626192219'
/** Number shown at the bottom of every booking page, for barbers who want the app (owner's sales line). */
export const SALES_PHONE = '+216 58 874 825'
export const SALES_WHATSAPP = 'https://wa.me/21658874825'
export const SITE_URL = 'https://www.we-discipline.com'
export const TAGLINE = 'Agenda, caisse et clients pour barbiers'
export const DESCRIPTION = 'H J’aime by We Discipline : réservation en ligne, agenda, caisse, kridi et clients fidèles pour les salons de coiffure et barbiers.'

/** WhatsApp link from the booking page footer: a barber who sees a shop's page can ask for the same app.
 *  The message names the shop, so the owner knows where the contact came from. */
export function makerWhatsAppLink(shopName: string): string {
  const shop = shopName.trim().slice(0, 80)
  const text = shop
    ? `Bonjour, j'ai vu la page de réservation de ${shop}. Je veux ${BRAND} pour mon salon.`
    : `Bonjour, je veux ${BRAND} pour mon salon.`
  return `${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`
}
