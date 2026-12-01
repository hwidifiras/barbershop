/**
 * lib/viber.ts
 * Viber Bot API — отправка сообщений и регистрация вебхука.
 *
 * Как это работает (объяснение):
 * Viber Bot API — это сервис Viber для бизнесов (называется "Public Account").
 * Каждый бот имеет уникальный auth-token. Все запросы идут на chatapi.viber.com.
 * В отличие от Telegram, аутентификация через заголовок X-Viber-Auth-Token.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'

const BASE = 'https://chatapi.viber.com/pa'

// ─── Подпись вебхука ───────────────────────────────────────────────────────────
// Viber подписывает КАЖДЫЙ callback HMAC-SHA256 от сырого тела запроса, ключ —
// auth-токен бота (тот самый, что уже хранится в businesses.viber_bot_token —
// отдельного секрета не нужно). Подпись приходит в заголовке
// X-Viber-Content-Signature. Без сверки businessId (публичный, из ссылки на
// страницу записи) достаточно, чтобы дёргать /api/viber/webhook от имени любого
// отправителя — сверка обязательна ДО разбора JSON, по точно тем же байтам,
// что подписывал Viber.
export function verifyViberSignature(botToken: string, rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false
  const expected = createHmac('sha256', botToken).update(rawBody).digest('hex')
  const expectedBuf = Buffer.from(expected)
  const actualBuf = Buffer.from(signatureHeader)
  return expectedBuf.length === actualBuf.length && timingSafeEqual(expectedBuf, actualBuf)
}

// ─── Отправить текстовое сообщение ────────────────────────────────────────────

export async function sendViberMessage(
  token: string,
  userId: string,
  text: string
): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/send_message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Viber-Auth-Token': token,
      },
      body: JSON.stringify({
        receiver: userId,
        min_api_version: 1,
        sender: { name: 'H J’aime' },
        type: 'text',
        text,
      }),
    })
    const json = await res.json()
    // Viber возвращает status=0 при успехе (0 = ok, остальное = ошибка)
    if (json.status !== 0) {
      console.error('[viber] sendMessage error:', json.status_message)
      return false
    }
    return true
  } catch (err) {
    console.error('[viber] sendMessage exception:', err)
    return false
  }
}

// ─── Зарегистрировать вебхук ───────────────────────────────────────────────────
// Вебхук — это адрес на вашем сервере, куда Viber будет присылать сообщения от пользователей.

export async function setViberWebhook(
  token: string,
  webhookUrl: string
): Promise<{ ok: boolean; description?: string }> {
  try {
    const res = await fetch(`${BASE}/set_webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Viber-Auth-Token': token,
      },
      body: JSON.stringify({
        url: webhookUrl,
        event_types: ['conversation_started', 'message', 'subscribed'],
        send_name: true,
      }),
    })
    const json = await res.json()
    if (json.status !== 0) {
      return { ok: false, description: json.status_message ?? 'Unknown error' }
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, description: String(err) }
  }
}

// ─── Получить информацию о боте (для проверки токена) ─────────────────────────

export async function getViberBotInfo(
  token: string
): Promise<{ ok: boolean; name?: string; uri?: string }> {
  try {
    const res = await fetch(`${BASE}/get_account_info`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Viber-Auth-Token': token,
      },
      body: JSON.stringify({}),
    })
    const json = await res.json()
    if (json.status !== 0) {
      return { ok: false }
    }
    return { ok: true, name: json.name, uri: json.uri }
  } catch {
    return { ok: false }
  }
}

// ─── Шаблоны сообщений (те же что в Telegram, но без HTML-тегов) ──────────────
// Viber поддерживает только простой текст в базовом режиме

export function tplNewBooking(opts: {
  clientName: string
  serviceName: string
  date: string
  time: string
  employeeName?: string
  source?: string
}): string {
  const source = opts.source === 'online' ? ' (online)' : ''
  return [
    `📅 New booking${source}`,
    ``,
    `👤 Client: ${opts.clientName}`,
    `✂️ Service: ${opts.serviceName}`,
    `🕐 ${opts.date} at ${opts.time}`,
    opts.employeeName ? `👷 Employee: ${opts.employeeName}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export function tplReminder(opts: {
  clientName: string
  serviceName: string
  date: string
  time: string
  isOneHour?: boolean
}): string {
  const when = opts.isOneHour ? 'in 1 hour ⏰' : 'tomorrow 📅'
  return [
    `🔔 Appointment ${when}`,
    ``,
    `👤 ${opts.clientName}`,
    `✂️ ${opts.serviceName}`,
    `🕐 ${opts.date} at ${opts.time}`,
  ].join('\n')
}

export function tplLowStock(opts: {
  itemName: string
  quantity: number
  unit: string
  threshold: number
  locale?: string
}): string {
  const fr = opts.locale === 'fr'
  return [
    fr ? '⚠️ Alerte de stock faible' : '⚠️ Low stock alert',
    '',
    `📦 ${opts.itemName}`,
    fr
      ? `Stock actuel : ${opts.quantity} ${opts.unit} (seuil : ${opts.threshold})`
      : `Current: ${opts.quantity} ${opts.unit} (threshold: ${opts.threshold})`,
  ].join('\n')
}

export function tplThankYou(opts: {
  clientName: string
  serviceName: string
}): string {
  return [
    `✅ Visit completed`,
    ``,
    `👤 ${opts.clientName}`,
    `✂️ ${opts.serviceName}`,
    `Thank-you message sent to client.`,
  ].join('\n')
}

// ─── Шаблоны для клиентов ─────────────────────────────────────────────────────

export function tplReminderClient(opts: {
  clientName: string
  serviceName: string
  date: string
  time: string
  businessName: string
  address?: string
  isOneHour?: boolean
  locale?: string
}): string {
  const fr = opts.locale === 'fr'
  const when = fr ? (opts.isOneHour ? 'dans 1 heure ⏰' : 'demain 📅') : (opts.isOneHour ? 'через 1 час ⏰' : 'завтра 📅')
  const lines = [
    fr ? `🔔 Rappel de rendez-vous ${when}` : `🔔 Напоминание о записи ${when}`,
    '',
    `👤 ${opts.clientName}`,
    `✂️ ${opts.serviceName}`,
    fr ? `🕐 ${opts.date} à ${opts.time}` : `🕐 ${opts.date} в ${opts.time}`,
    `🏠 ${opts.businessName}`,
  ]
  if (opts.address) lines.push(`📍 ${fr ? 'Adresse' : 'Адрес'} : ${opts.address}`)
  return lines.join('\n')
}

export function tplThankYouClient(opts: {
  clientName: string
  serviceName: string
  businessName: string
  bookingUrl?: string
  locale?: string
}): string {
  const fr = opts.locale === 'fr'
  const lines = [
    fr ? `✅ Merci pour votre visite, ${opts.clientName} !` : `✅ Спасибо за визит, ${opts.clientName}!`,
    '',
    `✂️ ${opts.serviceName}`,
    `🏠 ${opts.businessName}`,
    '',
    fr ? 'Nous serions ravis de vous revoir !' : 'Будем рады видеть вас снова!',
  ]
  if (opts.bookingUrl) lines.push('', fr ? `📅 Réserver à nouveau : ${opts.bookingUrl}` : `📅 Записаться: ${opts.bookingUrl}`)
  return lines.join('\n')
}

export function tplReactivation(opts: {
  clientName: string
  businessName: string
  bookingUrl?: string
  locale?: string
}): string {
  const fr = opts.locale === 'fr'
  const lines = [
    fr ? `👋 ${opts.clientName}, cela fait longtemps !` : `👋 ${opts.clientName}, давно не виделись!`,
    '',
    fr ? `Revenez chez ${opts.businessName} : nous serions ravis de vous revoir !` : `Приходите снова в ${opts.businessName} — будем рады!`,
  ]
  if (opts.bookingUrl) lines.push('', fr ? `📅 Réserver maintenant : ${opts.bookingUrl}` : `📅 Записаться: ${opts.bookingUrl}`)
  return lines.join('\n')
}

export function tplBirthday(opts: {
  clientName: string
  businessName: string
  bookingUrl?: string
  locale?: string
}): string {
  const fr = opts.locale === 'fr'
  const lines = [
    fr ? `🎂 Joyeux anniversaire, ${opts.clientName} !` : `🎂 С днём рождения, ${opts.clientName}!`,
    '',
    fr ? `Toute l'équipe de ${opts.businessName} vous souhaite le meilleur ! 🎉` : `Команда ${opts.businessName} поздравляет вас и желает всего самого лучшего! 🎉`,
  ]
  if (opts.bookingUrl) lines.push('', fr ? `🎁 Faites-vous plaisir : ${opts.bookingUrl}` : `🎁 Записаться на визит: ${opts.bookingUrl}`)
  return lines.join('\\n')
}
