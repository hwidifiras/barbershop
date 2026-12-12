// Public home page of H J’aime by We Discipline.
import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND, COMPANY, CALL_PHONES, WHATSAPP_LINK, WHATSAPP_PHONE, DESCRIPTION, MAKER, TAGLINE } from '@/lib/brand'

export const metadata: Metadata = { alternates: { canonical: '/' } }

const FEATURES = [
  ['Réservation en ligne', 'Votre lien et votre QR code : le client choisit son barbier et son heure, sans appeler.'],
  ['Agenda du jour', 'Les rendez-vous, les clients sans RDV, les absences et les jours de repos.'],
  ['Retard et file d’attente', 'Le client voit où en est le barbier avant de venir.'],
  ['Caisse et kridi', 'Encaissez en un geste, suivez les recettes et les crédits.'],
  ['Clients fidèles', 'Le rendez-vous de chaque semaine se réserve tout seul.'],
  ['Équipe', 'Chaque barbier a son accès, avec les droits que vous choisissez.'],
] as const

export default function HomePage() {
  return (
    <main className="min-h-dvh bg-[#0e0e0f] text-[#f3efe6]">
      <header className="max-w-4xl mx-auto flex items-center justify-between gap-3 px-5 py-5">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon.svg" alt="" width={40} height={40} />
          <div>
            <div className="font-bold leading-tight">{BRAND}</div>
            <div className="text-xs text-[#f3efe6]/60">by {MAKER}</div>
          </div>
        </div>
        <Link href="/login" className="text-sm font-semibold underline underline-offset-4">Se connecter</Link>
      </header>

      <section className="max-w-4xl mx-auto px-5 pt-10 pb-12">
        <h1 className="text-4xl md:text-5xl font-extrabold leading-tight">{TAGLINE}.</h1>
        <p className="mt-4 max-w-xl text-[#f3efe6]/75">{DESCRIPTION}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/register" className="min-h-[52px] inline-flex items-center rounded-xl bg-[#c9a24b] px-6 font-bold text-[#111]">Créer mon salon</Link>
          <Link href="/login" className="min-h-[52px] inline-flex items-center rounded-xl border border-white/25 px-6 font-semibold">J’ai déjà un compte</Link>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-5 pb-14 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
        {FEATURES.map(([title, text]) => (
          <div key={title} className="rounded-xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-bold text-[#c9a24b]">{title}</h2>
            <p className="mt-1 text-sm text-[#f3efe6]/70">{text}</p>
          </div>
        ))}
      </section>

      <section className="max-w-4xl mx-auto px-5 pb-12 text-sm text-[#f3efe6]/70">
        <h2 className="font-bold text-[#f3efe6]">Qui sommes-nous</h2>
        <p className="mt-1 max-w-2xl">{BRAND} est développé en Tunisie par {MAKER}, un produit de {COMPANY}, avec et pour les barbiers. Les données des salons sont hébergées dans l’Union européenne et ne sont jamais vendues. La connexion avec Google sert uniquement à créer et ouvrir votre compte.</p>
      </section>

      <footer className="max-w-4xl mx-auto px-5 py-8 border-t border-white/10 flex flex-wrap gap-4 text-sm text-[#f3efe6]/60">
        <span>© 2026 {BRAND} by {MAKER} · {MAKER} est un produit de {COMPANY}</span>
        <a href={WHATSAPP_LINK} target="_blank" rel="noopener noreferrer" className="underline">WhatsApp {WHATSAPP_PHONE}</a>
        <span>Tél. {CALL_PHONES.map((p, i) => <span key={p.href}>{i > 0 ? ' / ' : ''}<a href={p.href} className="underline">{p.label}</a></span>)}</span>
        <Link href="/terms" className="underline">Conditions</Link>
        <Link href="/privacy" className="underline">Confidentialité</Link>
        <Link href="/cookies" className="underline">Cookies</Link>
        <Link href="/mentions-legales" className="underline">Mentions légales</Link>
      </footer>
    </main>
  )
}
