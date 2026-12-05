'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { findClientByPhone } from '@/lib/client-identity'
import { normalizePhone } from '@/lib/phone'
import { balanceOf, splitPayment } from '@/lib/kridi'
import { fr, fmt } from '@/lib/barbershop-fr'
import { matchesClient } from '@/lib/barbershop-pos'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  WifiOff,
  RefreshCw,
  CloudOff,
  CalendarDays,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import {
  cacheData,
  getCachedData,
  queueTransaction,
  getPendingTransactions,
  markTransactionSynced,
  getPendingCount,
  type CachedService,
  type CachedEmployee,
  type CachedClient,
} from '@/lib/offline-db'

interface Service { id: string; name: string; price: number; duration_min: number; category: string | null }
interface Employee { id: string; name: string; avatar_url?: string | null }
interface Client { id: string; name: string; phone: string | null }
interface CartItem { service: Service; qty: number }
type PaymentMethod = 'cash' | 'card' | 'transfer'

interface BookingContext {
  bookingId: string
  clientId: string
  serviceId: string
  staffId: string
  label: string
  lines?: Service[]
  discount?: number
}

interface POSTerminalProps {
  businessId: string
  /** Barbershop mode: the phone number identifies the client (no duplicates). */
  barbershop?: boolean
  currency: string
  services: Service[]
  employees: Employee[]
  clients: Client[]
  bookingContext?: BookingContext
}

export function POSTerminal({ businessId, barbershop = false, currency, services: initialServices, employees: initialEmployees, clients: initialClients, bookingContext }: POSTerminalProps) {
  const supabase = createClient()
  const router = useRouter()
  // Where "Encaisser" was tapped (today / agenda), to go back there after the payment.
  const from = useSearchParams().get('from')
  const t = useTranslations('pos')
  const locale = useLocale()

  // ─── POS state ────────────────────────────────────────────────────────────
  const [cart, setCart] = useState<CartItem[]>([])
  const [selectedEmployee, setSelectedEmployee] = useState('')
  const [selectedClient, setSelectedClient] = useState('')
  const [clientQuery, setClientQuery] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [discount, setDiscount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [activeTab, setActiveTab] = useState<'services' | 'cart'>(bookingContext ? 'cart' : 'services')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [successAmount, setSuccessAmount] = useState(0)
  // bookingId to update appointment status after checkout
  const [activeBookingId] = useState(bookingContext?.bookingId ?? '')
  const [showBookingBanner, setShowBookingBanner] = useState(!!bookingContext)
  // Barbershop kridi: what the client really hands over ('' = the whole total); the rest goes to kridi.
  const [receivedInput, setReceivedInput] = useState('')
  const [owed, setOwed] = useState<{ clientId: string; amount: number } | null>(null)
  const [successKridi, setSuccessKridi] = useState(0)
  const [kridiError, setKridiError] = useState('')

  // Walk-in → save as client
  const [showSaveModal, setShowSaveModal] = useState(false)
  const [walkinTxId, setWalkinTxId] = useState('')
  const [saveForm, setSaveForm] = useState({ name: '', phone: '', email: '', notes: '' })
  const [savingClient, setSavingClient] = useState(false)

  // ─── Offline state ────────────────────────────────────────────────────────
  const [isOnline, setIsOnline] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)
  const [syncing, setSyncing] = useState(false)
  const [syncError, setSyncError] = useState('')

  // Active data — switches between server-loaded props and IndexedDB cache
  const [activeServices, setActiveServices] = useState<Service[]>(initialServices)
  const [activeEmployees, setActiveEmployees] = useState<Employee[]>(initialEmployees)
  const [activeClients, setActiveClients] = useState<Client[]>(initialClients)

  // ─── On mount (online): refresh clients from Supabase ───────────────────
  useEffect(() => {
    if (!navigator.onLine) return
    ;(async () => {
      const { data } = await supabase
        .from('clients')
        .select('id, name, phone')
        .eq('business_id', businessId)
        .order('name')
        .limit(200)
      if (data && data.length) setActiveClients(data as Client[])
    })().catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ─── On mount: cache POS data to IndexedDB ──────────────────────────────
  useEffect(() => {
    if (initialServices.length) {
      cacheData<CachedService>('services_cache', initialServices).catch(() => {})
    }
    if (initialEmployees.length) {
      cacheData<CachedEmployee>('employees_cache', initialEmployees).catch(() => {})
    }
    if (initialClients.length) {
      cacheData<CachedClient>('clients_cache', initialClients).catch(() => {})
    }
  }, [initialServices, initialEmployees, initialClients])

  // ─── On mount: prefill from booking context ──────────────────────────────
  useEffect(() => {
    if (!bookingContext) return
    if (bookingContext.lines && bookingContext.lines.length > 0) {
      // Barbershop booking with supplements / an offer: load every line and the package discount.
      setCart(bookingContext.lines.map((l) => ({ service: l, qty: 1 })))
      if (bookingContext.discount) setDiscount(bookingContext.discount)
    } else {
      const svc = initialServices.find((s) => s.id === bookingContext.serviceId)
      if (svc) setCart([{ service: svc, qty: 1 }])
    }
    if (bookingContext.clientId) setSelectedClient(bookingContext.clientId)
    if (bookingContext.staffId) setSelectedEmployee(bookingContext.staffId)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []) // only once on mount

  // ─── On mount: load pending count ──────────────────────────────────────
  useEffect(() => {
    getPendingCount().then(setPendingCount).catch(() => {})
  }, [])

  // ─── Online / offline detection ──────────────────────────────────────────
  useEffect(() => {
    const setOnline = () => setIsOnline(true)
    const setOffline = () => setIsOnline(false)
    setIsOnline(navigator.onLine)
    window.addEventListener('online', setOnline)
    window.addEventListener('offline', setOffline)
    return () => {
      window.removeEventListener('online', setOnline)
      window.removeEventListener('offline', setOffline)
    }
  }, [])

  // ─── When going offline: load data from IndexedDB if props are empty ───
  useEffect(() => {
    if (!isOnline && activeServices.length === 0) {
      getCachedData<Service>('services_cache').then((s) => { if (s.length) setActiveServices(s) }).catch(() => {})
      getCachedData<Employee>('employees_cache').then((e) => { if (e.length) setActiveEmployees(e) }).catch(() => {})
      getCachedData<Client>('clients_cache').then((c) => { if (c.length) setActiveClients(c) }).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline])

  // ─── Sync queue when coming back online ──────────────────────────────────
  const syncQueue = useCallback(async () => {
    setSyncing(true)
    setSyncError('')
    try {
      const pending = await getPendingTransactions()
      for (const tx of pending) {
        const { error } = await supabase.from('transactions').insert({
          business_id: tx.business_id,
          client_id: tx.client_id,
          employee_id: tx.employee_id,
          amount: tx.amount,
          payment_method: tx.payment_method,
          status: 'completed',
          items: tx.items,
        })
        if (!error) {
          await markTransactionSynced(tx.id)
        }
      }
      const remaining = await getPendingCount()
      setPendingCount(remaining)
    } catch {
      setSyncError(t('offlineSyncError'))
    } finally {
      setSyncing(false)
    }
  }, [supabase])

  useEffect(() => {
    if (isOnline && pendingCount > 0) {
      syncQueue()
    }
  }, [isOnline, pendingCount, syncQueue])

  // ─── Cart helpers ─────────────────────────────────────────────────────────
  const addToCart = (service: Service) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.service.id === service.id)
      if (existing) return prev.map((i) => i.service.id === service.id ? { ...i, qty: i.qty + 1 } : i)
      return [...prev, { service, qty: 1 }]
    })
  }

  const updateQty = (serviceId: string, delta: number) => {
    setCart((prev) =>
      prev.map((i) => i.service.id === serviceId ? { ...i, qty: i.qty + delta } : i).filter((i) => i.qty > 0)
    )
  }

  const subtotal = cart.reduce((sum, i) => sum + i.service.price * i.qty, 0)
  const total = Math.max(0, subtotal - discount)
  const clientForKridi = barbershop ? activeClients.find((c) => c.id === selectedClient) ?? null : null
  const kridiAllowed = !!clientForKridi && !!clientForKridi.name?.trim() && !!normalizePhone(clientForKridi.phone) && isOnline
  const split = splitPayment(total, kridiAllowed ? receivedInput : '')
  const categories = Array.from(new Set(activeServices.map((s) => s.category ?? 'Other')))

  // Barbershop: search beyond the first 200 clients by name or number.
  useEffect(() => {
    const q = clientQuery.replace(/[,()%*\\]/g, ' ').trim()
    if (!barbershop || q.length < 3 || !isOnline) return
    let cancelled = false
    const digits = q.replace(/\D/g, '').replace(/^(00216|216(?=\d{3}))/, '')
    const filter = digits.length >= 3 ? `name.ilike.%${q}%,phone_key.ilike.%${digits}%` : `name.ilike.%${q}%`
    supabase.from('clients').select('id, name, phone').eq('business_id', businessId).or(filter).limit(20)
      .then(({ data }) => {
        if (cancelled || !data) return
        setActiveClients((list) => [...list, ...(data as Client[]).filter((c) => !list.some((x) => x.id === c.id))])
      })
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientQuery, barbershop, isOnline, businessId])
  const shownClients = barbershop && clientQuery.trim()
    ? activeClients.filter((c) => c.id === selectedClient || matchesClient(c, clientQuery))
    : activeClients
  const serviceCategories = barbershop ? [''] : categories

  // What the selected client already owes (barbershop), shown next to the client.
  useEffect(() => {
    if (!barbershop || !selectedClient || !isOnline) return
    let cancelled = false
    supabase.from('client_ledger').select('kind, amount').eq('business_id', businessId).eq('client_id', selectedClient)
      .then(({ data }) => { if (!cancelled) setOwed({ clientId: selectedClient, amount: balanceOf(data ?? []) }) })
    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barbershop, selectedClient, isOnline, businessId])
  const owedNow = owed && owed.clientId === selectedClient ? owed.amount : 0

  // ─── Checkout ─────────────────────────────────────────────────────────────
  async function checkout() {
    if (cart.length === 0) return
    setLoading(true); setKridiError('')
    const items = cart.map((i) => ({
      service_id: i.service.id,
      name: i.service.name,
      price: i.service.price,
      qty: i.qty,
    }))

    try {
      if (!isOnline) {
        // ── Offline: save to IndexedDB queue ──────────────────────────────
        const queued = await queueTransaction({
          business_id: businessId,
          client_id: selectedClient || null,
          employee_id: selectedEmployee || null,
          amount: total,
          payment_method: barbershop ? 'cash' : paymentMethod,
          items,
        })
        setReceiptNumber(queued.local_receipt)
        setPendingCount((n) => n + 1)
      } else {
        // ── Online: normal Supabase insert ────────────────────────────────
        const wasWalkin = !selectedClient
        const { data, error } = await supabase
          .from('transactions')
          .insert({
            business_id: businessId,
            ...(barbershop ? { appointment_id: activeBookingId || null } : {}),
            client_id: selectedClient || null,
            employee_id: selectedEmployee || null,
            // Money really received; the full price stays in `items`. Without kridi this equals the total.
            amount: split.received,
            payment_method: barbershop ? 'cash' : paymentMethod,
            status: 'completed',
            items,
          })
          .select('receipt_number, id')
          .single()

        if (error) throw error
        if (split.kridi > 0 && selectedClient) {
          const { error: lErr } = await supabase.from('client_ledger').insert({
            business_id: businessId, client_id: selectedClient, kind: 'credit', amount: split.kridi, transaction_id: data.id,
          })
          if (lErr) {
            // Never keep a sale whose unpaid part was not recorded: remove it so the barber can retry.
            // No delete right on sales: mark it refunded, so it is not counted.
            await supabase.from('transactions').update({ status: 'refunded' }).eq('id', data.id)
            setKridiError(fr.caisse.errorKridi)
            return
          }
        }
        setReceiptNumber(data.receipt_number ?? '')
        router.refresh()

        // ── If came from Booking: mark appointment as paid ────────────────
        if (activeBookingId) {
          supabase
            .from('appointments')
            .update({ status: 'paid' })
            .eq('id', activeBookingId)
            .then(({ error: apptErr }) => {
              if (apptErr) console.error('[POS] Failed to update booking status:', apptErr)
            })
        }

        if (wasWalkin && data.id) {
          setWalkinTxId(data.id)
          setSaveForm({ name: '', phone: '', email: '', notes: '' })
          setShowSaveModal(true)
        }
      }

      setSuccessAmount(isOnline ? split.received : total)
      setSuccessKridi(isOnline ? split.kridi : 0)
      setSuccess(true)
      setCart([])
      setDiscount(0)
      setReceivedInput('')
      setSelectedClient('')
      setShowBookingBanner(false)
    } catch (err) {
      console.error(err)
      // Migration 058: a second completed sale for the same visit is refused by the database.
      const code = (err as { code?: string } | null)?.code
      if (barbershop) setKridiError(code === '23505' ? fr.caisse.alreadyPaid : fr.caisse.errorSale)
    } finally {
      setLoading(false)
    }
  }

  // ─── Save walk-in as client ───────────────────────────────────────────────
  async function saveWalkinAsClient() {
    if (!saveForm.name.trim()) return
    setSavingClient(true)
    // Barbershop mode: a number that already exists is the same client; reuse that record.
    const existing = barbershop && saveForm.phone ? await findClientByPhone(supabase, businessId, saveForm.phone) : null
    const { data: client } = existing ? { data: { id: existing.id } } : await supabase
      .from('clients')
      .insert({
        business_id: businessId,
        name: saveForm.name.trim(),
        phone: (barbershop ? normalizePhone(saveForm.phone) : null) ?? (saveForm.phone || null),
        email: saveForm.email || null,
        notes: saveForm.notes || null,
      })
      .select('id')
      .single()

    if (client) {
      if (walkinTxId) {
        await supabase.from('transactions').update({ client_id: client.id }).eq('id', walkinTxId)
      }
      if (!existing) setActiveClients((prev) => [...prev, { id: client.id, name: saveForm.name.trim(), phone: saveForm.phone || null }])
    }
    setSavingClient(false)
    setShowSaveModal(false)
    setWalkinTxId('')
  }

  // ─── Success screen ───────────────────────────────────────────────────────
  if (success) {
    const isOfflineReceipt = receiptNumber.startsWith('OFFLINE-')
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-sm w-full space-y-3">
          <Card className="text-center">
            <CardContent className="pt-8 pb-8">
              <CheckCircle2 className={`w-12 h-12 mx-auto mb-4 ${isOfflineReceipt ? 'text-orange-500' : 'text-green-500'}`} />
              <h2 className="text-xl font-semibold text-gray-900 mb-1">{t('success.heading')}</h2>
              <p className="text-sm text-gray-500 mb-1">{t('success.receipt')} {receiptNumber}</p>
              {isOfflineReceipt && (
                <p className="text-xs text-orange-600 bg-orange-50 rounded-lg px-3 py-2 mb-3">
                  Saved offline. Will sync when internet is restored.
                </p>
              )}
              <p className="text-2xl font-bold text-gray-900 mb-1">{formatCurrency(successAmount, currency, locale)}</p>
              {successKridi > 0 && <p className="text-sm font-semibold text-orange-600 mb-1">{fmt(fr.caisse.kridiDone, { amount: formatCurrency(successKridi, currency, locale) })}</p>}
              <div className="mb-5" />
              {barbershop ? (
                // Barbershop (SPEC 4.15): paying is a step after a visit, so the main button goes back there.
                <div className="space-y-2">
                  <Button onClick={() => router.push(from === 'today' ? '/dashboard' : from === 'agenda' ? '/booking' : '/recettes')} className="w-full min-h-[48px]">
                    {from === 'today' ? fr.recettes.backToday : from === 'agenda' ? fr.recettes.backAgenda : fr.recettes.seeTakings}
                  </Button>
                  <Button variant="outline" onClick={() => { setSuccess(false); setShowSaveModal(false) }} className="w-full min-h-[48px]">{t('success.newSale')}</Button>
                </div>
              ) : (
                <Button onClick={() => { setSuccess(false); setShowSaveModal(false) }} className="w-full">{t('success.newSale')}</Button>
              )}
            </CardContent>
          </Card>

          {/* Walk-in → save as client prompt */}
          {showSaveModal && (
            <Card>
              <CardContent className="pt-5 pb-5">
                <p className="text-sm font-semibold text-gray-900 mb-3">{t('saveClientPrompt')}</p>
                <div className="space-y-2">
                  <input
                    type="text"
                    placeholder={t('saveClientNamePlaceholder')}
                    value={saveForm.name}
                    onChange={(e) => setSaveForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="tel"
                    placeholder={t('saveClientPhonePlaceholder')}
                    value={saveForm.phone}
                    onChange={(e) => setSaveForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="email"
                    placeholder={t('saveClientEmailPlaceholder')}
                    value={saveForm.email}
                    onChange={(e) => setSaveForm((f) => ({ ...f, email: e.target.value }))}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <textarea
                    placeholder={t('saveClientNotesPlaceholder')}
                    value={saveForm.notes}
                    onChange={(e) => setSaveForm((f) => ({ ...f, notes: e.target.value }))}
                    rows={2}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setShowSaveModal(false)}
                    className="flex-1 border border-gray-200 rounded-lg py-2 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    {barbershop ? fr.caisse.skip : 'Skip'}
                  </button>
                  <button
                    onClick={saveWalkinAsClient}
                    disabled={!saveForm.name.trim() || savingClient}
                    className="flex-1 bg-blue-600 text-white rounded-lg py-2 text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
                  >
                    {savingClient ? '…' : t('saveClientSave')}
                  </button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    )
  }

  // ─── Main POS UI ──────────────────────────────────────────────────────────
  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Offline / sync banners */}
      {!isOnline && (
        <div className="flex items-center gap-2 px-4 py-2 bg-orange-50 border-b border-orange-200 text-orange-800 text-sm">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span className="font-medium">{t('offlineMode')}</span>
          <span className="text-orange-600">— {t('offlineSyncAuto')}</span>
          {pendingCount > 0 && (
            <span className="ml-auto font-semibold">{pendingCount} pending</span>
          )}
        </div>
      )}

      {isOnline && pendingCount > 0 && (
        <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 border-b border-blue-200 text-blue-800 text-sm">
          {syncing ? (
            <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
          ) : (
            <CloudOff className="w-4 h-4 shrink-0" />
          )}
          <span>
            {syncing
              ? `Syncing ${pendingCount} offline sale${pendingCount > 1 ? 's' : ''}…`
              : `${pendingCount} offline sale${pendingCount > 1 ? 's' : ''} pending sync`}
          </span>
          {!syncing && (
            <button onClick={syncQueue} className="ml-auto text-blue-600 hover:text-blue-800 font-medium underline">
              Sync now
            </button>
          )}
          {syncError && <span className="text-red-600 text-xs ml-2">{syncError}</span>}
        </div>
      )}

      {/* Booking context banner */}
      {showBookingBanner && bookingContext && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-indigo-50 border-b border-indigo-200 text-indigo-900 text-sm">
          <CalendarDays className="w-4 h-4 shrink-0 text-indigo-500" />
          <span>{t('bookingBanner')} <strong>{bookingContext.label}</strong></span>
        </div>
      )}

      {/* Mobile tab bar */}
      <div className="md:hidden flex border-b border-gray-200 bg-white sticky top-0 z-10 shrink-0">
        <button
          onClick={() => setActiveTab('services')}
          className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'services' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500'}`}
        >
          {t('servicesTab')}
        </button>
        <button
          onClick={() => setActiveTab('cart')}
          className={`flex-1 py-3 text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${activeTab === 'cart' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500'}`}
        >
          {t('cart')}
          {cart.length > 0 && (
            <span className="bg-blue-600 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center leading-none">
              {cart.reduce((s, i) => s + i.qty, 0)}
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 flex gap-0 min-h-0">
        {/* ── Service grid ──────────────────────────────────────────────── */}
        <div className={`flex-1 p-6 overflow-y-auto ${activeTab !== 'services' ? 'hidden md:block' : ''}`}>
          <div className="space-y-6">
            {serviceCategories.map((cat) => (
              <div key={cat}>
                {cat && <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">{cat}</h3>}
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {activeServices.filter((s) => barbershop || (s.category ?? 'Other') === cat).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => addToCart(s)}
                      className={`text-left p-4 bg-white rounded-xl border border-gray-200 hover:border-blue-400 hover:shadow-sm transition-all${barbershop ? ' min-h-[112px] active:bg-gray-100' : ''}`}
                    >
                      <div className={`font-medium text-gray-900 mb-1 ${barbershop ? 'text-base' : 'text-sm'}`}>{s.name}</div>
                      <div className="text-blue-600 font-semibold">{formatCurrency(s.price, currency, locale)}</div>
                      <div className="text-xs text-gray-400 mt-0.5">{s.duration_min} min</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {activeServices.length === 0 && (
              <div className="text-center py-12 text-gray-500">
                {t('noServices')}{' '}
                <a href="/settings?tab=services" className="text-blue-600 hover:underline">
                  {t('addServices')}
                </a>
              </div>
            )}
          </div>
        </div>

        {/* ── Cart ──────────────────────────────────────────────────────── */}
        <div className={`bg-white border-l border-gray-200 flex-col md:w-80 md:shrink-0 ${activeTab !== 'cart' ? 'hidden md:flex' : 'flex w-full'}`}>
          <div className="p-4 border-b border-gray-100">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <ShoppingCart className="w-4 h-4" />
              {t('cart')} ({cart.reduce((s, i) => s + i.qty, 0)})
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase">{t('clientLabel')}</label>
              {barbershop && (
                <input type="search" value={clientQuery} onChange={(e) => setClientQuery(e.target.value)}
                  placeholder={fr.clients.searchPlaceholder} aria-label={fr.clients.searchPlaceholder} autoComplete="off"
                  className="w-full mt-1 min-h-[48px] border border-gray-200 rounded-lg px-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500" />
              )}
              <select
                value={selectedClient}
                onChange={(e) => setSelectedClient(e.target.value)}
                className="w-full mt-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">{t('walkIn')}</option>
                {shownClients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
              </select>
            </div>

            {barbershop && owedNow > 0 && (
              <p className="text-sm font-semibold text-orange-600">{fmt(fr.caisse.owes, { amount: formatCurrency(owedNow, currency, locale) })}</p>
            )}

            {barbershop && activeEmployees.length > 0 && (
              <div>
                <div className="text-xs font-medium text-gray-500 uppercase">{t('employeeLabel')}</div>
                <div className="mt-1 flex flex-wrap gap-2">
                  {activeEmployees.map((e) => {
                    const on = selectedEmployee === e.id
                    return (
                      // Tapping the chosen barber again clears the choice.
                      <button key={e.id} type="button" aria-pressed={on} onClick={() => setSelectedEmployee(on ? '' : e.id)}
                        className={`min-h-[48px] inline-flex items-center gap-2 rounded-full border pl-1.5 pr-4 text-sm font-medium ${on ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-700 border-gray-300'}`}>
                        {e.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={e.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                        ) : (
                          <span className="w-9 h-9 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center font-semibold">{e.name.trim()[0]?.toUpperCase()}</span>
                        )}
                        {e.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {!barbershop && activeEmployees.length > 0 && (
              <div>
                <label className="text-xs font-medium text-gray-500 uppercase">{t('employeeLabel')}</label>
                <select
                  value={selectedEmployee}
                  onChange={(e) => setSelectedEmployee(e.target.value)}
                  className="w-full mt-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">{t('anyEmployee')}</option>
                  {activeEmployees.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </div>
            )}

            {cart.length === 0 ? (
              <div className="text-center text-sm text-gray-400 py-6">{t('emptyCart')}</div>
            ) : (
              cart.map((item) => (
                <div key={item.service.id} className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-900 truncate">{item.service.name}</div>
                    <div className="text-xs text-gray-500">{formatCurrency(item.service.price, currency, locale)}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => updateQty(item.service.id, -1)} className="p-1 rounded hover:bg-gray-100">
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-6 text-center text-sm font-medium">{item.qty}</span>
                    <button onClick={() => updateQty(item.service.id, 1)} className="p-1 rounded hover:bg-gray-100">
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => setCart((c) => c.filter((i) => i.service.id !== item.service.id))}
                      className="p-1 rounded hover:bg-red-50 text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}

            {cart.length > 0 && (
              <div>
                <label className="text-xs font-medium text-gray-500 uppercase">{t('discountLabel')}</label>
                <input
                  type="number"
                  min={0}
                  max={subtotal}
                  value={discount || ''}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="w-full mt-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="0"
                />
              </div>
            )}
          </div>

          <div className="p-4 border-t border-gray-100 space-y-3">
            <div className={barbershop ? 'hidden' : 'grid grid-cols-3 gap-1'}>
              {(['cash', 'card', 'transfer'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 rounded-lg text-xs font-medium capitalize transition-colors ${
                    paymentMethod === m ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {t(`paymentMethods.${m}`)}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-gray-500">{t('totalLabel')}</span>
              <span className="text-xl font-bold text-gray-900">{formatCurrency(total, currency, locale)}</span>
            </div>
            {barbershop && cart.length > 0 && (
              kridiAllowed ? (
                <div className="space-y-2">
                  <label className="block">
                    <span className="text-xs font-medium text-gray-500 uppercase">{fr.caisse.received}</span>
                    <input type="text" inputMode="decimal" value={receivedInput} placeholder={String(total)}
                      onChange={(e) => setReceivedInput(e.target.value)}
                      className="w-full mt-1 border border-gray-200 rounded-lg px-3 min-h-[48px] text-base focus:outline-none focus:ring-2 focus:ring-blue-500" />
                  </label>
                  <button type="button" onClick={() => setReceivedInput('0')}
                    className="w-full min-h-[44px] rounded-lg border border-orange-300 text-orange-700 text-sm font-semibold">{fr.caisse.allKridi}</button>
                  {split.kridi > 0 && (
                    <p className="text-sm font-semibold text-orange-600" aria-live="polite">{fmt(fr.caisse.rest, { amount: formatCurrency(split.kridi, currency, locale) })}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs text-gray-500">{isOnline ? fr.caisse.needClient : fr.caisse.offline}</p>
              )
            )}
            {kridiError && <p role="alert" className="text-sm text-red-600">{kridiError}</p>}
            <Button
              onClick={checkout}
              disabled={cart.length === 0 || loading}
              className={`w-full h-12 text-base ${!isOnline ? 'bg-orange-500 hover:bg-orange-600' : ''}`}
            >
              {loading
                ? t('processing')
                : isOnline
                  ? t('chargeButton')
                  : `${t('offlineSaveButton')} · ${formatCurrency(total, currency, locale)}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
