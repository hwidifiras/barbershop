import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import { Header } from '@/components/layout/header'
import { getTranslations } from 'next-intl/server'
import { ClientDetailView } from './client-detail-view'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { getTelegramBotInfo } from '@/lib/telegram'
import { getAuthUser } from '@/lib/auth-user'
import { getBusinessForOwner } from '@/lib/business'
import { isBarbershopMode } from '@/lib/vertical'
import { MakeLoyalButton } from '@/components/barbershop/make-loyal-button'
import { loadRhythmOptions } from '@/lib/barbershop-recurring-data'
import { describeRhythm } from '@/lib/barbershop-recurring'
import { fr } from '@/lib/barbershop-fr'
import { normalizePhone } from '@/lib/phone'
import { KridiPanel } from './kridi-panel'
import { balanceOf } from '@/lib/kridi'

export default async function ClientDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const supabase = await createClient()
  const t = await getTranslations('clientDetail')
  const user = await getAuthUser()

  const business = await getBusinessForOwner(user!.id)
  if (!business) redirect('/onboarding')

  const { data: client } = await supabase
    .from('clients')
    .select('id, name, phone, email, birthday, notes, tags, total_visits, total_spent, last_visit_at, created_at, telegram_id, viber_user_id, whatsapp_number')
    .eq('id', params.id)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!client) notFound()

  const telegramInfo = business.telegram_bot_token
    ? await getTelegramBotInfo(business.telegram_bot_token)
    : { ok: false as const }
  const telegramBotUsername = telegramInfo.ok
    ? (telegramInfo as { ok: true; result?: { username: string } }).result?.username ?? null
    : null

  const { data: appointments } = await supabase
    .from('appointments')
    .select('id, starts_at, ends_at, status, price, services(name), employees(name)')
    .eq('client_id', client.id)
    .eq('business_id', business.id)
    .order('starts_at', { ascending: false })
    .limit(20)

  const barbershop = isBarbershopMode(business)
  const { data: ledger } = barbershop
    ? await supabase.from('client_ledger').select('id, kind, amount, created_at').eq('business_id', business.id).eq('client_id', client.id)
    : { data: null }
  const rhythm = barbershop ? await loadRhythmOptions(supabase, business.id, business.timezone ?? 'UTC') : null
  const { data: series } = barbershop
    ? await supabase.from('recurring_bookings').select('id, anchor_date, interval_days, start_time, paused')
        .eq('business_id', business.id).eq('client_id', client.id).eq('active', true).order('created_at')
    : { data: null }

  return (
    <>
      <Header
        title={client.name}
        actions={
          <Link href="/crm" className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
            <ChevronLeft className="w-4 h-4" />{t('backToClients')}
          </Link>
        }
      />
      {barbershop && (
        <div className="px-6 pt-6 max-w-4xl">
          <KridiPanel
            businessId={business.id} clientId={client.id} currency={business.currency} timezone={business.timezone ?? 'UTC'}
            eligible={!!client.name?.trim() && !!normalizePhone(client.phone)} entries={ledger ?? []}
          />
          {!!series?.length && (
            <div className="mt-3 max-w-sm space-y-2">
              {series.map((s) => (
                <Link key={s.id} href={`/crm?view=fideles&edit=${s.id}`} className="flex items-center justify-between gap-3 min-h-[48px] rounded-xl border border-gray-300 bg-white px-3 text-sm">
                  <span className="min-w-0 truncate text-gray-900">🔁 {describeRhythm(s.anchor_date, s.interval_days, s.start_time)}{s.paused ? ` · ${fr.recurring.paused}` : ''}</span>
                  <span className="shrink-0 font-semibold text-gray-900 underline">{fr.recurring.edit}</span>
                </Link>
              ))}
            </div>
          )}
          {rhythm && !series?.length && (
            <div className="mt-3 max-w-sm">
              <MakeLoyalButton business={{ id: business.id, name: business.name }} client={{ id: client.id, name: client.name, phone: client.phone }}
                services={rhythm.services} barbers={rhythm.barbers} today={rhythm.today} />
            </div>
          )}
        </div>
      )}
      <ClientDetailView
        client={client}
        appointments={appointments ?? []}
        currency={business.currency}
        timezone={business.timezone}
        businessId={business.id}
        telegramBotUsername={telegramBotUsername}
        barbershop={barbershop}
        owed={balanceOf(ledger ?? [])}
      />
    </>
  )
}
