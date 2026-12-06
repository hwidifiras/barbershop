'use server'

// The owner manages barber logins (docs/barbershop-mode/SPEC.md 4.24). Every action checks that the caller
// owns the shop and the barber is theirs. An auth account is only ever changed or deleted when it was
// created as a barber account of this shop (app_metadata.barber_of, writable only by the server).

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isValidLogin, loginToEmail, normalizeLogin, parseRights, passwordProblem, type Rights } from '@/lib/barber-access'

export type AccessResult = { ok: true } | { ok: false; error: 'not_allowed' | 'bad_login' | 'login_taken' | 'weak_password' | 'failed' }

async function ownedBarber(employeeId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: business } = await supabase.from('businesses').select('id')
    .eq('owner_id', user.id).order('created_at', { ascending: true }).limit(1).maybeSingle()
  if (!business) return null
  const admin = createServiceClient()
  const { data: barber } = await admin.from('employees').select('id, name, user_id, access_login, access_rights')
    .eq('id', employeeId).eq('business_id', business.id).maybeSingle()
  // The owner's own employee row is never turned into a barber login.
  if (!barber || barber.user_id === user.id) return null
  return { admin, barber, businessId: business.id }
}

async function barberAccount(admin: ReturnType<typeof createServiceClient>, userId: string, businessId: string) {
  const { data } = await admin.auth.admin.getUserById(userId)
  return data?.user && data.user.app_metadata?.barber_of === businessId ? data.user : null
}

export async function createBarberAccess(employeeId: string, login: string, password: string): Promise<AccessResult> {
  const ctx = await ownedBarber(employeeId)
  if (!ctx) return { ok: false, error: 'not_allowed' }
  const { admin, barber, businessId } = ctx
  if (!isValidLogin(login)) return { ok: false, error: 'bad_login' }
  if (passwordProblem(password, login, barber.name)) return { ok: false, error: 'weak_password' }
  if (barber.user_id && (await barberAccount(admin, barber.user_id, businessId))) return { ok: false, error: 'failed' }

  const { data, error } = await admin.auth.admin.createUser({
    email: loginToEmail(login), password, email_confirm: true,
    app_metadata: { barber_of: businessId }, user_metadata: { name: barber.name },
  })
  if (error || !data.user) return { ok: false, error: /already|registered|exists/i.test(error?.message ?? '') ? 'login_taken' : 'failed' }
  const { error: linkError } = await admin.from('employees')
    .update({ user_id: data.user.id, access_login: normalizeLogin(login), access_rights: parseRights(null) })
    .eq('id', employeeId).eq('business_id', businessId)
  if (linkError) {
    await admin.auth.admin.deleteUser(data.user.id)
    return { ok: false, error: 'failed' }
  }
  return { ok: true }
}

export async function setBarberRights(employeeId: string, rights: Rights): Promise<AccessResult> {
  const ctx = await ownedBarber(employeeId)
  if (!ctx) return { ok: false, error: 'not_allowed' }
  const { error } = await ctx.admin.from('employees').update({ access_rights: parseRights(rights) })
    .eq('id', employeeId).eq('business_id', ctx.businessId)
  if (!error && rights.suspended && ctx.barber.user_id) {
    await ctx.admin.from('push_subscriptions').delete().eq('business_id', ctx.businessId).eq('user_id', ctx.barber.user_id)
  }
  return error ? { ok: false, error: 'failed' } : { ok: true }
}

export async function resetBarberPassword(employeeId: string, password: string): Promise<AccessResult> {
  const ctx = await ownedBarber(employeeId)
  if (!ctx?.barber.user_id) return { ok: false, error: 'not_allowed' }
  if (passwordProblem(password, ctx.barber.access_login ?? '', ctx.barber.name)) return { ok: false, error: 'weak_password' }
  if (!(await barberAccount(ctx.admin, ctx.barber.user_id, ctx.businessId))) return { ok: false, error: 'not_allowed' }
  const { error } = await ctx.admin.auth.admin.updateUserById(ctx.barber.user_id, { password })
  return error ? { ok: false, error: 'failed' } : { ok: true }
}

/** Removes the login. The barber, the past visits and the sales stay in the shop's records. */
export async function deleteBarberAccess(employeeId: string): Promise<AccessResult> {
  const ctx = await ownedBarber(employeeId)
  if (!ctx) return { ok: false, error: 'not_allowed' }
  const { admin, barber, businessId } = ctx
  if (barber.user_id && (await barberAccount(admin, barber.user_id, businessId))) {
    const { error } = await admin.auth.admin.deleteUser(barber.user_id)
    if (error) return { ok: false, error: 'failed' }
    await admin.from('push_subscriptions').delete().eq('business_id', businessId).eq('user_id', barber.user_id)
  }
  const { error } = await admin.from('employees').update({ user_id: null, access_login: null, access_rights: {} })
    .eq('id', employeeId).eq('business_id', businessId)
  return error ? { ok: false, error: 'failed' } : { ok: true }
}
