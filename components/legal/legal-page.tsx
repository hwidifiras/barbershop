// Shared layout of the public legal pages (privacy, terms, legal notice). Plain text sections, French.
import type { ReactNode } from 'react'
import Link from 'next/link'
import { CALL_PHONES, COMPANY, LEGAL, MAKER, WHATSAPP_LINK, WHATSAPP_PHONE } from '@/lib/brand'

export type LegalSection = { title: string; body: ReactNode[] }

export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro?: ReactNode; sections: LegalSection[] }) {
  return (
    <div className="max-w-3xl mx-auto py-14 px-4 sm:px-6 text-gray-700 leading-relaxed">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">{title}</h1>
      <p className="text-sm text-gray-500 mb-8">Dernière mise à jour : {updated}</p>
      {intro && <div className="mb-8">{intro}</div>}
      {sections.map((s, i) => (
        <section key={s.title} className="mb-7">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">{i + 1}. {s.title}</h2>
          <div className="space-y-2">{s.body.map((b, j) => <div key={j}>{b}</div>)}</div>
        </section>
      ))}
      <section className="mt-10 rounded-xl border border-gray-200 p-5">
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Contact</h2>
        <ContactLines />
        <p className="mt-3 text-sm">
          <Link href="/privacy" className="underline">Confidentialité</Link> · <Link href="/terms" className="underline">Conditions d’utilisation</Link> · <Link href="/mentions-legales" className="underline">Mentions légales</Link>
        </p>
      </section>
    </div>
  )
}

export function ContactLines() {
  return (
    <div className="space-y-1">
      <p>{MAKER}, un produit de {COMPANY}{LEGAL.form ? ` (${LEGAL.form})` : ''}.</p>
      {LEGAL.address && <p>Adresse : {LEGAL.address}</p>}
      {LEGAL.email && <p>E-mail : <a href={`mailto:${LEGAL.email}`} className="underline">{LEGAL.email}</a></p>}
      <p>WhatsApp : <a href={WHATSAPP_LINK} className="underline">{WHATSAPP_PHONE}</a></p>
      <p>Tél. : {CALL_PHONES.map((p, i) => <span key={p.href}>{i > 0 ? ' / ' : ''}<a href={p.href} className="underline">{p.label}</a></span>)}</p>
    </div>
  )
}

export const ul = (items: ReactNode[]) => (
  <ul className="list-disc pl-6 space-y-1">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
)
