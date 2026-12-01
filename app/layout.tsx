import type { Metadata, Viewport } from 'next'
import { inter } from '@/lib/app-font'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import enMessages from '../messages/en.json'
import './globals.css'
import { BRAND, DESCRIPTION, MAKER, SITE_URL, TAGLINE } from '@/lib/brand'

// English fallback used only when the request-scoped next-intl config is
// unavailable (see RootLayout below).
const FALLBACK_MESSAGES = enMessages as Awaited<ReturnType<typeof getMessages>>


export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${BRAND} — ${TAGLINE}`,
  description: DESCRIPTION,
  applicationName: BRAND,
  keywords: ['H J’aime', 'We Discipline', 'barbier', 'salon de coiffure', 'réservation en ligne', 'agenda barbier'],
  authors: [{ name: MAKER, url: SITE_URL }],
  // PWA
  manifest: '/site.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: "H J'aime",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    type: 'website',
    siteName: `${BRAND} by ${MAKER}`,
    title: `${BRAND} — ${TAGLINE}`,
    description: DESCRIPTION,
    locale: 'fr_FR',
    images: [{ url: '/og-hjaime.png', width: 1200, height: 630, alt: `${BRAND} by ${MAKER}` }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${BRAND} — ${TAGLINE}`,
    description: DESCRIPTION,
    images: ['/og-hjaime.png'],
  },
}

export const viewport: Viewport = {
  themeColor: '#0e0e0f',
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // getLocale() / getMessages() read the request-scoped next-intl config. While
  // Next renders an error page (a not-found, or an exception bubbling to the
  // root) that scope can be missing and these throw — which would take the
  // error page down with it, leaving Next to emit a bare "Internal Server
  // Error". Degrade to English so the layout always renders. (issue #15)
  let locale = 'en'
  let messages = FALLBACK_MESSAGES
  try {
    locale = await getLocale()
    messages = await getMessages()
  } catch (err) {
    console.error('[RootLayout] next-intl request config unavailable, falling back to en:', err)
  }

  return (
    <html lang={locale}>
      <body className={inter.className}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
