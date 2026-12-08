'use client'

// Which app shell the page sits in, for shared pieces (the Header) that behave differently in barbershop
// mode. Set by app/(dashboard)/layout.tsx; legacy (multi-business) screens keep the default.

import { createContext, useContext } from 'react'

const ShellMode = createContext<'legacy' | 'barbershop'>('legacy')

export function BarbershopShellMode({ children }: { children: React.ReactNode }) {
  return <ShellMode.Provider value="barbershop">{children}</ShellMode.Provider>
}

export function useShellMode() {
  return useContext(ShellMode)
}
