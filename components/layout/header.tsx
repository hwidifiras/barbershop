'use client'

import { useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { AlertsBell } from '@/components/barbershop/alerts-bell'
import { DoneNotice } from '@/components/barbershop/done-notice'
import { usePhoneLayout, useShellMode } from '@/components/layout/shell-mode'

interface HeaderProps {
  title: string
  actions?: React.ReactNode
}

export function Header({ title, actions }: HeaderProps) {
  // Callers pass an arbitrary action row (0-3+ buttons/links). Rather than
  // trust every caller to protect against overflow, the actions row owns its
  // own overflow-x here — a real scroll container clips its own overflow
  // instead of stretching the sticky header (and, on this app's fixed-shell
  // layout, the page's actual horizontal scroll container) wider than the
  // viewport. See settings-tabs.tsx for the same pattern.
  const barbershop = useShellMode() === 'barbershop'
  // Barbershop on a phone: the bell lives in the black top bar (BarberShell), not here.
  const phone = usePhoneLayout()
  const actionsRef = useRef<HTMLDivElement>(null)
  const [actionsOverflow, setActionsOverflow] = useState(false)

  useEffect(() => {
    function measure() {
      const el = actionsRef.current
      if (!el) return
      setActionsOverflow(el.scrollWidth > el.clientWidth + 1)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [actions])

  return (
    <>
    {/* shrink-0: the header is a child of the layout's scrolling flex column; without it a long page (the
        client list) squeezed the header below its 56px height and its buttons spilled over the border. */}
    <header className="h-14 shrink-0 border-b border-gray-200 bg-white flex items-center px-4 md:px-6 gap-4 sticky top-0 z-10">
      <h1 className="text-base font-semibold text-gray-900 flex-1">{title}</h1>
      {actions && (
        <div className="relative min-w-0">
          <div
            ref={actionsRef}
            className="flex items-center gap-2 overflow-x-auto flex-nowrap min-w-0 max-w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          >
            {actions}
          </div>
          {actionsOverflow && (
            <div className="pointer-events-none absolute top-0 right-0 h-full w-6 bg-gradient-to-l from-white to-transparent" />
          )}
        </div>
      )}
      {barbershop ? (phone === false && <AlertsBell />) : (
        // Legacy screens: a full page load, so the tab also changes when already on Settings.
        <a href="/settings?tab=notifications" aria-label="Notifications" className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 transition-colors shrink-0">
          <Bell className="w-4 h-4" />
        </a>
      )}
    </header>
    {barbershop && <DoneNotice />}
    </>
  )
}
