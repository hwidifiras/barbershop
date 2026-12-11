import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Header } from '@/components/layout/header'
import { getTranslations } from 'next-intl/server'
import { SettingsTabs } from './settings-tabs'
import { getAuthUser } from '@/lib/auth-user'
import { closePopupOn } from '@/lib/barbershop-close-popup-flag'
import { waManualOn } from '@/lib/barbershop-wa-manual'
import { unpaidDaysOf } from '@/lib/barbershop-unpaid'

export default async function SettingsPage() {
  const supabase = await createClient()
  const t = await getTranslations('settings')
  const user = await getAuthUser()
  if (!user) redirect('/login')

  const { data: business } = await supabase
    .from('businesses')
    .select('id, name, slug, type, phone, email, address, timezone, currency, plan, plan_expires_at, telegram_bot_token, telegram_chat_id, viber_bot_token, viber_chat_id, owner_whatsapp, email_provider, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, resend_api_key, meta_whatsapp_phone_number_id, meta_whatsapp_access_token, wa_template_confirmation, wa_template_reminder, wa_template_thankyou, wa_template_reactivation, wa_template_birthday, wa_template_language, brand_color, notification_language, logo_url, enabled_modules, barbershop_mode, online_booking_enabled, show_delay_estimate, show_public_queue, time_tabs, auto_reminders, fixed_slots, rhythm, booking_opens_on, move_auto_action, move_auto_minutes, booking_default_barber')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!business) redirect('/onboarding')
  // Read apart: works before migration 063 (then off).
  const closePopup = await closePopupOn(supabase, business.id)
  const waManual = await waManualOn(supabase, business.id)
  // Read apart: works before migration 067 (then 2 days).
  const unpaidDays = await unpaidDaysOf(supabase, business.id)

  const [
    { data: services },
    { data: employees },
    { data: businessHours },
    { data: offers },
    { data: poseRows },
  ] = await Promise.all([
    supabase
      .from('services')
      .select('id, name, description, price, duration_min, category, category_key, is_active, capacity, kind, bookable_alone, bookable_online, includes, exclusive_group')
      .eq('business_id', business.id)
      .order('name'),
    supabase
      .from('employees')
      .select('id, name, role, email, phone, is_active, avatar_url, days_off, user_id, access_login, access_rights')
      .eq('business_id', business.id)
      .order('name'),
    supabase
      .from('business_hours')
      .select('day_of_week, is_open, open_time, close_time, break_start, break_end')
      .eq('business_id', business.id)
      .order('day_of_week'),
    supabase
      .from('offers')
      .select('id, name, price, service_ids, barber_ids, valid_from, valid_to, is_active')
      .eq('business_id', business.id)
      .order('created_at'),
    // SPEC 4.41: pose numbers read apart: a missing column (migration 069 not run) = no pose, page as before.
    supabase.from('services').select('id, pose_after_min, pose_min').eq('business_id', business.id)
      .then((r) => (r.error ? { data: [] } : r)),
  ])
  const poseById = new Map((poseRows ?? []).map((p) => [p.id, p]))
  // SPEC 4.42: hidden extras read apart (missing column = none, page as before).
  const { data: hiddenRows } = await supabase.from('services').select('id, hidden_addons').eq('business_id', business.id)
    .then((r) => (r.error ? { data: [] as { id: string; hidden_addons: string[] | null }[] } : r))
  const hiddenById = new Map((hiddenRows ?? []).map((h) => [h.id, h.hidden_addons ?? []]))

  return (
    <>
      <Header title={t('title')} />
      <SettingsTabs
        business={{ ...business, close_popup: closePopup, wa_manual: waManual, unpaid_days: unpaidDays }}
        services={(services ?? []).map((sv) => ({ ...sv, pose_after_min: poseById.get(sv.id)?.pose_after_min ?? null, pose_min: poseById.get(sv.id)?.pose_min ?? null, hidden_addons: hiddenById.get(sv.id) ?? [] }))}
        offers={(offers ?? []).map((o) => ({ ...o, price: Number(o.price) }))}
        employees={employees ?? []}
        workingHours={businessHours ?? []}
        userEmail={user.email ?? ''}
      />
    </>
  )
}
