import { describe, expect, it } from 'vitest'
import { CALL_PHONES, WHATSAPP_LINK, makerWhatsAppLink } from '@/lib/brand'

describe('makerWhatsAppLink (booking page footer)', () => {
  it('WhatsApp is 58 874 825; both numbers can be called', () => {
    expect(WHATSAPP_LINK).toBe('https://wa.me/21658874825')
    expect(CALL_PHONES.map((p) => p.href)).toEqual(['tel:+21658874825', 'tel:+21626192219'])
    for (const p of CALL_PHONES) expect(p.label.replace(/\D/g, '')).toBe(p.href.replace(/\D/g, ''))
  })

  it('opens our WhatsApp with a message naming the shop', () => {
    const url = makerWhatsAppLink('Nouri milano')
    expect(url.startsWith(`${WHATSAPP_LINK}?text=`)).toBe(true)
    const text = decodeURIComponent(url.split('?text=')[1])
    expect(text).toContain('Nouri milano')
    expect(text).toContain('pour mon salon')
  })

  it('encodes special characters so the link never breaks', () => {
    const url = makerWhatsAppLink("Chez Ali & Fils #1 ?")
    const query = url.split('?text=')[1]
    expect(query).not.toMatch(/[ &#?]/)
    expect(decodeURIComponent(query)).toContain('Chez Ali & Fils #1 ?')
  })

  it('works without a shop name and caps very long names', () => {
    expect(decodeURIComponent(makerWhatsAppLink('  ').split('?text=')[1])).toBe('Bonjour, je veux H J’aime pour mon salon.')
    const long = decodeURIComponent(makerWhatsAppLink('x'.repeat(500)).split('?text=')[1])
    expect(long.length).toBeLessThan(200)
  })
})
