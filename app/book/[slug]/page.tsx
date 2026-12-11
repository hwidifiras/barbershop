export const dynamic = 'force-dynamic'

import { createServiceClient } from '@/lib/supabase/service'
import { defaultBarberId } from '@/lib/barbershop-default-barber'
import { notFound } from 'next/navigation'
import { PublicBookingForm } from './booking-form'
import { getTelegramBotInfo } from '@/lib/telegram'
import { getViberBotInfo } from '@/lib/viber'
import { LangSwitcher } from '@/components/layout/lang-switcher'
import { getTranslations } from 'next-intl/server'
import { isBarbershopMode } from '@/lib/vertical'
import { accentFor } from '@/lib/barbershop-theme'
import { fr } from '@/lib/barbershop-fr'
import { BarberBooking } from './barber-booking'
import { bricolage, dmSans } from '@/lib/landing-fonts'
import barberStyles from './barber-booking.module.css'
import { bookingCheckpoints, queueNow, type Checkpoint } from '@/lib/barbershop-delay'
import { dayRangeIso } from '@/lib/barbershop-today'
import type { FloorBarber } from './queue-strip'
import { resolveRhythm } from '@/lib/barbershop-rhythm'

export async function generateMetadata(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const t = await getTranslations('publicBooking')
  const supabase = createServiceClient()
  const { data } = await supabase
    .from('businesses')
    .select('name, type, barbershop_mode')
    .eq('slug', params.slug)
    .maybeSingle()

  if (data && isBarbershopMode(data)) {
    return { title: `${fr.booking.headerTagline} — ${data.name}` }
  }

  return {
    title: data ? `${t('bookAnAppointment')} — ${data.name}` : t('bookAnAppointment'),
  }
}

type DayRow = { id: string; employee_id: string | null; starts_at: string; ends_at: string; status: string; closed_at: string | null; pose_from: string | null; pose_until: string | null }

/** Today's visits of the shop, read once for the public queue (4.17) and the slot delay (4.19). */
async function loadToday(supabase: ReturnType<typeof createServiceClient>, businessId: string, tz: string, ymd: string): Promise<DayRow[]> {
  const { from, to } = dayRangeIso(ymd, tz)
  const { data } = await supabase
    .from('appointments')
    .select('id, employee_id, starts_at, ends_at, status, closed_at, pose_from, pose_until')
    .eq('business_id', businessId)
    .gte('starts_at', from).lt('starts_at', to)
  return (data ?? []) as DayRow[]
}

function shopFloor(todays: DayRow[], tz: string, barbers: { id: string; name: string; avatar_url: string | null }[]): { barbers: FloorBarber[]; updatedAt: string } {
  const now = Date.now()
  const rows: FloorBarber[] = []
  for (const b of barbers) {
    const queue = queueNow(todays.filter((a) => a.employee_id === b.id), now)
    if (queue) rows.push({ id: b.id, name: b.name, avatar_url: b.avatar_url ?? null, queue })
  }
  return {
    barbers: rows,
    updatedAt: new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date(now)),
  }
}

/** SPEC 4.19: per barber, when they are free again after each visit today (null = estimate unreliable). */
function slotDelays(todays: DayRow[], barbers: { id: string }[], ymd: string): { ymd: string; byBarber: Record<string, Checkpoint[] | null> } {
  const now = Date.now()
  const byBarber: Record<string, Checkpoint[] | null> = {}
  for (const b of barbers) byBarber[b.id] = bookingCheckpoints(todays.filter((a) => a.employee_id === b.id), now)
  return { ymd, byBarber }
}

export default async function PublicBookingPage(props: {
  params: Promise<{ slug: string }>
  searchParams?: Promise<{ b?: string; s?: string }>
}) {
  const params = await props.params;
  const query = (await props.searchParams) ?? {}
  const t = await getTranslations('publicBooking')
  const supabase = createServiceClient()

  // Public data — brand_color included for warm/premium design
  const { data: business } = await supabase
    .from('businesses')
    .select('id, name, type, phone, logo_url, currency, slug, timezone, address, brand_color, barbershop_mode, online_booking_enabled, show_public_queue, show_delay_estimate, fixed_slots, booking_opens_on, booking_default_barber, onboarding_completed, rhythm, time_tabs')
    .eq('slug', params.slug)
    .maybeSingle()

  // A shop that never finished sign-up (including spam accounts) has no public page.
  if (!business || !business.onboarding_completed) notFound()

  // Barbershop mode (docs/barbershop-mode/SPEC.md 4.9): phone-first flow, French only.
  // Every other business type falls through to the unchanged standard page below.
  if (isBarbershopMode(business)) {
    const accent = accentFor(business.brand_color)

    if (business.online_booking_enabled === false) {
      return (
        <div
          className={`${barberStyles.root} ${bricolage.variable} ${dmSans.variable}`}
          style={{ '--accent': accent } as React.CSSProperties}
        >
          <main className={barberStyles.main} style={{ textAlign: 'center', paddingTop: 72 }}>
            <h1 className={`${barberStyles.h2} ${barberStyles.display}`}>{fr.booking.onlineOffTitle}</h1>
            <p className={barberStyles.muted}>{business.name}</p>
            <p className={barberStyles.muted}>{fr.booking.onlineOffBody}</p>
            {business.phone && (
              <div className={barberStyles.actions}>
                <a className={barberStyles.btn} href={`tel:${business.phone.replace(/[^\d+]/g, '')}`}>{fr.booking.callShop}</a>
              </div>
            )}
          </main>
        </div>
      )
    }

    const todayInTz = new Intl.DateTimeFormat('en-CA', {
      timeZone: business.timezone ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date())

    const [{ data: bServices }, { data: bBarbers }, { data: bHours }, { data: bOffers }, { data: bPose }] = await Promise.all([
      supabase
        .from('services')
        .select('id, name, description, price, duration_min, category, category_key, kind, bookable_alone, bookable_online, is_active, includes, exclusive_group')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .eq('bookable_online', true)
        .order('category', { nullsFirst: false })
        .order('name'),
      supabase
        .from('employees')
        .select('id, name, avatar_url, created_at, rhythm')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .order('name'),
      supabase
        .from('business_hours')
        .select('day_of_week, is_open, open_time, close_time, break_start, break_end')
        .eq('business_id', business.id)
        .order('day_of_week'),
      // Offers that have not ended yet; the page and /api/book re-check validity per visit date.
      supabase
        .from('offers')
        .select('id, name, price, service_ids, barber_ids, valid_from, valid_to, is_active')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .or(`valid_to.is.null,valid_to.gte.${todayInTz}`)
        .order('created_at'),
      // SPEC 4.41: pose numbers, read apart: a missing column (migration 069 not run) = no pose, page as before.
      supabase.from('services').select('id, pose_after_min, pose_min').eq('business_id', business.id)
        .then((r) => (r.error ? { data: [] } : r)),
    ])
    const poseById = new Map((bPose ?? []).map((p) => [p.id, p]))
    // SPEC 4.42: extras hidden after a main service, read apart (missing column = every extra, as before).
    const { data: bHidden } = await supabase.from('services').select('id, hidden_addons').eq('business_id', business.id)
      .then((r) => (r.error ? { data: [] as { id: string; hidden_addons: string[] | null }[] } : r))
    const hiddenById = new Map((bHidden ?? []).map((h) => [h.id, h.hidden_addons ?? []]))

    // SPEC 4.17: "En ce moment au salon", only when the shop turned it on. Counts per barber, never who.
    const tzB = business.timezone ?? 'UTC'
    const todays = business.show_public_queue || business.show_delay_estimate
      ? await loadToday(supabase, business.id, tzB, todayInTz)
      : []
    const floor = business.show_public_queue ? shopFloor(todays, tzB, bBarbers ?? []) : null
    // SPEC 4.19: today's slots show "~+45 min" when the barber runs late (follows the delay switch).
    const delays = business.show_delay_estimate ? slotDelays(todays, bBarbers ?? [], todayInTz) : null

    return (
      <BarberBooking
        business={{
          id: business.id, name: business.name, currency: business.currency, slug: business.slug,
          timezone: business.timezone, address: business.address ?? null, phone: business.phone ?? null,
          logo_url: business.logo_url ?? null,
        }}
        services={(bServices ?? []).map((sv) => ({ ...sv, kind: sv.kind === 'supplement' ? 'supplement' : 'main', includes: sv.includes ?? [], pose_after_min: poseById.get(sv.id)?.pose_after_min ?? null, pose_min: poseById.get(sv.id)?.pose_min ?? null, hidden_addons: hiddenById.get(sv.id) ?? [] }))}
        offers={(bOffers ?? []).map((o) => ({ ...o, price: Number(o.price) }))}
        barbers={(() => {
          // SPEC 4.27: the pre-selected barber comes first.
          const first = defaultBarberId(business.booking_default_barber, bBarbers ?? [])
          return [...(bBarbers ?? [])].sort((a, b) => Number(b.id === first) - Number(a.id === first))
        })()}
        workingHours={bHours ?? []}
        accent={accent}
        initialBarberId={query.b ?? null}
        defaultBarberId={defaultBarberId(business.booking_default_barber, bBarbers ?? [])}
        initialServiceId={query.s ?? null}
        floor={floor}
        slotDelays={delays}
        fixedSlots={!!business.fixed_slots}
        rhythms={Object.fromEntries((bBarbers ?? []).map((b) => [b.id, resolveRhythm(business.rhythm, b.rhythm)]))}
        opensOn={business.booking_opens_on ?? null}
        timeTabs={!!business.time_tabs}
      />
    )
  }

  // Tokens fetched server-side only — never serialised to the client
  const { data: bizTokens } = await supabase
    .from('businesses')
    .select('telegram_bot_token, viber_bot_token')
    .eq('id', business.id)
    .maybeSingle()

  const [
    { data: services },
    { data: employees },
    { data: businessHours },
    telegramInfo,
    viberInfo,
  ] = await Promise.all([
    supabase
      .from('services')
      .select('id, name, description, price, duration_min, category, capacity')
      .eq('business_id', business.id)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('employees')
      .select('id, name')
      .eq('business_id', business.id)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('business_hours')
      .select('day_of_week, is_open, open_time, close_time, break_start, break_end')
      .eq('business_id', business.id)
      .order('day_of_week'),
    bizTokens?.telegram_bot_token
      ? getTelegramBotInfo(bizTokens.telegram_bot_token)
      : Promise.resolve({ ok: false as const }),
    bizTokens?.viber_bot_token
      ? getViberBotInfo(bizTokens.viber_bot_token)
      : Promise.resolve({ ok: false as const }),
  ])

  const telegramBotUsername = telegramInfo.ok ? (telegramInfo as { ok: true; result: { username: string } }).result?.username ?? null : null
  const viberBotUri = viberInfo.ok ? (viberInfo as { ok: true; uri?: string }).uri ?? null : null

  const brandColor = business.brand_color || '#2D2926'

  return (
    <div
      style={{
        '--brand': brandColor,
        '--brand-light': `${brandColor}18`,
      } as React.CSSProperties}
    >
      {/* Header */}
      <header style={{ background: 'white', borderBottom: '0.5px solid #E8E0D8', padding: '14px 16px' }}>
        <div style={{ maxWidth: 448, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 12 }}>
          {business.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={business.logo_url} alt={business.name} style={{ width: 38, height: 38, borderRadius: 10, objectFit: 'cover' }} />
          ) : (
            <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--brand)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 500, fontSize: 16 }}>
              {business.name[0]}
            </div>
          )}
          <div style={{ minWidth: 0, flex: '1 1 auto' }}>
            <div style={{ fontSize: 15, fontWeight: 500, color: '#2D2926', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{business.name}</div>
            <div style={{ fontSize: 12, color: '#9A8E85' }}>{t('bookAnAppointment')}</div>
          </div>
          <div style={{ flexShrink: 0 }}><LangSwitcher variant="light" /></div>
        </div>
      </header>

      {/* Content */}
      <div style={{ background: '#FBF8F5', minHeight: 'calc(100vh - 67px)', padding: '20px 16px' }}>
        <div style={{ maxWidth: 448, margin: '0 auto' }}>
          <PublicBookingForm
            business={business}
            services={services ?? []}
            employees={employees ?? []}
            workingHours={businessHours ?? []}
            telegramBotUsername={telegramBotUsername}
            viberBotUri={viberBotUri}
          />
        </div>
      </div>
    </div>
  )
}
