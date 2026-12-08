// Checks that a webhook call really comes from Meta (docs/barbershop-mode/SPEC.md 4.36). Server only.
// Meta signs the raw body with the app secret: header X-Hub-Signature-256 = "sha256=<hex hmac>".
import { createHmac, timingSafeEqual } from 'node:crypto'

export function waSignatureOk(raw: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith('sha256=') || !secret) return false
  const want = createHmac('sha256', secret).update(raw, 'utf8').digest('hex')
  const got = header.slice(7)
  if (got.length !== want.length || !/^[0-9a-f]+$/i.test(got)) return false
  return timingSafeEqual(Buffer.from(got, 'hex'), Buffer.from(want, 'hex'))
}
