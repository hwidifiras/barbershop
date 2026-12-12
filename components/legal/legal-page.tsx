// Shared layout of the public legal centre (privacy, terms, cookies, data processing agreement, legal notice).
// SaaS-style: hero band, tabs between documents, "En bref" summary, sticky table of contents, numbered sections
// with anchors, company identity card. French only. Server component (no client JS).
import type { ReactNode } from 'react'
import Link from 'next/link'
import { BRAND, CALL_PHONES, COMPANY, LEGAL, MAKER, SITE_URL, WHATSAPP_LINK, WHATSAPP_PHONE } from '@/lib/brand'

export type LegalSection = { id: string; title: string; body: ReactNode[] }
export type LegalDoc = 'privacy' | 'terms' | 'cookies' | 'dpa' | 'mentions'

export const LEGAL_DOCS: { key: LegalDoc; href: string; label: string }[] = [
  { key: 'privacy', href: '/privacy', label: 'Confidentialité' },
  { key: 'terms', href: '/terms', label: 'Conditions d’utilisation' },
  { key: 'cookies', href: '/cookies', label: 'Cookies' },
  { key: 'dpa', href: '/dpa', label: 'Traitement des données' },
  { key: 'mentions', href: '/mentions-legales', label: 'Mentions légales' },
]

export const LEGAL_UPDATED = '12 décembre 2026'
export const LEGAL_VERSION = '2.0'

export function LegalPage({ doc, title, lead, summary, sections }: {
  doc: LegalDoc; title: string; lead: string; summary?: ReactNode[]; sections: LegalSection[]
}) {
  return (
    <div className="bg-white text-gray-700">
      <header className="bg-gradient-to-br from-gray-950 via-gray-900 to-emerald-950 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Centre juridique · {BRAND} by {MAKER}</p>
          <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight">{title}</h1>
          <p className="mt-3 max-w-2xl text-gray-300 leading-relaxed">{lead}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs text-gray-300">
            <span className="rounded-full border border-white/15 px-3 py-1">Version {LEGAL_VERSION}</span>
            <span className="rounded-full border border-white/15 px-3 py-1">En vigueur le {LEGAL_UPDATED}</span>
            <span className="rounded-full border border-white/15 px-3 py-1">Édité par {COMPANY}</span>
          </div>
        </div>
        <nav aria-label="Documents juridiques" className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex gap-1 overflow-x-auto -mb-px">
            {LEGAL_DOCS.map(d => (
              <Link key={d.key} href={d.href} aria-current={d.key === doc ? 'page' : undefined}
                className={`whitespace-nowrap rounded-t-lg px-4 py-2.5 text-sm font-medium ${d.key === doc ? 'bg-white text-gray-900' : 'text-gray-300 hover:text-white'}`}>
                {d.label}
              </Link>
            ))}
          </div>
        </nav>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:grid lg:grid-cols-[230px_1fr] lg:gap-12">
        <aside className="hidden lg:block">
          <div className="sticky top-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">Sommaire</p>
            <Toc sections={sections} />
          </div>
        </aside>

        <article className="min-w-0 max-w-3xl leading-relaxed">
          <details className="lg:hidden mb-6 rounded-xl border border-gray-200 px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-gray-900">Sommaire ({sections.length} sections)</summary>
            <div className="mt-3"><Toc sections={sections} /></div>
          </details>

          {summary && summary.length > 0 && (
            <div className="mb-10 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-6">
              <p className="text-sm font-semibold text-emerald-900 mb-3">En bref</p>
              <ul className="space-y-2 text-sm text-emerald-950">
                {summary.map((s, i) => (
                  <li key={i} className="flex gap-2"><span aria-hidden className="mt-0.5 text-emerald-600">✓</span><span>{s}</span></li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-emerald-800">Ce résumé aide à la lecture ; seul le texte complet ci-dessous fait foi.</p>
            </div>
          )}

          {sections.map((s, i) => (
            <section key={s.id} id={s.id} className="scroll-mt-6 mb-10">
              <h2 className="flex items-baseline gap-3 text-xl font-semibold text-gray-900 mb-3">
                <span className="text-sm font-mono text-emerald-700">{String(i + 1).padStart(2, '0')}</span>
                <a href={`#${s.id}`} className="hover:underline">{s.title}</a>
              </h2>
              <div className="space-y-3">{s.body.map((b, j) => <div key={j}>{b}</div>)}</div>
            </section>
          ))}

          <CompanyCard />
        </article>
      </div>
    </div>
  )
}

function Toc({ sections }: { sections: LegalSection[] }) {
  return (
    <ol className="space-y-1.5 text-sm">
      {sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.id}`} className="flex gap-2 text-gray-600 hover:text-gray-900">
            <span className="font-mono text-xs text-gray-400 pt-0.5">{String(i + 1).padStart(2, '0')}</span>
            <span>{s.title}</span>
          </a>
        </li>
      ))}
    </ol>
  )
}

/** Who publishes the service: shown at the end of every legal document. */
export function CompanyCard() {
  return (
    <section className="mt-12 rounded-2xl border border-gray-200 bg-gray-50 p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Éditeur du service</p>
      <p className="mt-2 text-lg font-semibold text-gray-900">{COMPANY}{LEGAL.form ? ` (${LEGAL.form})` : ''}</p>
      <p className="text-sm text-gray-600">Société tunisienne de services informatiques et d’édition de logiciels, conceptrice et propriétaire de {BRAND} by {MAKER}.</p>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {LEGAL.rne && <Row k="Matricule fiscal" v={LEGAL.rne} />}
        {LEGAL.address && <Row k="Siège" v={LEGAL.address} />}
        {LEGAL.email && <Row k="E-mail" v={<a href={`mailto:${LEGAL.email}`} className="underline">{LEGAL.email}</a>} />}
        <Row k="WhatsApp" v={<a href={WHATSAPP_LINK} className="underline">{WHATSAPP_PHONE}</a>} />
        <Row k="Téléphone" v={CALL_PHONES.map((p, i) => <span key={p.href}>{i > 0 ? ' · ' : ''}<a href={p.href} className="underline">{p.label}</a></span>)} />
        <Row k="Site" v={<a href={SITE_URL} className="underline">{SITE_URL.replace('https://', '')}</a>} />
      </dl>
    </section>
  )
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div><dt className="text-gray-400 text-xs">{k}</dt><dd className="text-gray-900">{v}</dd></div>
}

/** How to reach us for a privacy or legal request (text for inside a section). */
export function ContactLine() {
  return (
    <p>
      Pour toute demande : {LEGAL.email ? <><a href={`mailto:${LEGAL.email}`} className="underline">{LEGAL.email}</a>, </> : null}
      WhatsApp <a href={WHATSAPP_LINK} className="underline">{WHATSAPP_PHONE}</a>
      {LEGAL.address ? <>, ou par courrier à {LEGAL.address}</> : null}.
    </p>
  )
}

export const ul = (items: ReactNode[]) => (
  <ul className="list-disc pl-6 space-y-1.5 marker:text-emerald-600">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
)

/** Simple two-or-three column table, scrolls sideways on a phone. */
export const table = (head: string[], rows: ReactNode[][]) => (
  <div className="overflow-x-auto rounded-xl border border-gray-200">
    <table className="w-full text-sm">
      {head.length > 0 && (
        <thead className="bg-gray-50 text-left text-gray-900">
          <tr>{head.map(h => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
        </thead>
      )}
      <tbody className="divide-y divide-gray-100 align-top">
        {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-2">{c}</td>)}</tr>)}
      </tbody>
    </table>
  </div>
)

export const note = (children: ReactNode) => (
  <div className="rounded-xl border-l-4 border-emerald-500 bg-gray-50 px-4 py-3 text-sm">{children}</div>
)
