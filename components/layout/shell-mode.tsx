'use client'

// Which app shell the page sits in, for shared pieces (the Header) that behave differently in barbershop
// mode. Set by app/(dashboard)/layout.tsx; legacy (multi-business) screens keep the default.

import { createContext, useContext, useSyncExternalStore } from 'react'

const ShellMode = createContext<'legacy' | 'barbershop'>('legacy')

export function BarbershopShellMode({ children }: { children: React.ReactNode }) {
  return <ShellMode.Provider value="barbershop">{children}</ShellMode.Provider>
}

export function useShellMode() {
  return useContext(ShellMode)
}

const PHONE_QUERY = '(max-width: 767px)'
function subscribePhone(cb: () => void) {
  const m = window.matchMedia(PHONE_QUERY)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}

/**
 * Phone layout (below Tailwind's `md`)? null on the server and before hydration. Lets one piece (the bell)
 * be mounted in only one place: the black top bar on phones, the page header on computers.
 */
export function usePhoneLayout(): boolean | null {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => null)
}
