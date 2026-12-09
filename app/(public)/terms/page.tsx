import type { Metadata } from 'next'
import { BRAND, COMPANY, CALL_PHONES, WHATSAPP_LINK, WHATSAPP_PHONE, MAKER } from '@/lib/brand'

export const metadata: Metadata = { title: `Conditions d’utilisation — ${BRAND}` }

const SECTIONS = [
  ['Le service', `${BRAND}, proposé par ${MAKER}, permet aux salons de coiffure et barbiers de gérer leurs réservations, leur agenda, leur caisse et leurs clients.`],
  ['Votre compte', 'Le responsable du salon garde ses identifiants confidentiels et répond de ce qui est fait avec son compte et ceux qu’il crée pour son équipe.'],
  ['Vos données', 'Les données de votre salon vous appartiennent. Vous pouvez en demander une copie ou la suppression.'],
  ['Vos clients', 'Vous informez vos clients de l’usage de leur nom et de leur numéro pour la réservation, et vous respectez la loi sur les données personnelles.'],
  ['Usage correct', 'Il est interdit d’utiliser le service pour envoyer du spam, nuire à autrui ou tenter d’accéder aux données d’un autre salon.'],
  ['Disponibilité', 'Nous faisons de notre mieux pour que le service reste disponible, sans pouvoir garantir une absence totale d’interruption.'],
  ['Tarifs', 'Les conditions d’abonnement vous sont communiquées avant tout paiement.'],
  ['Fin du service', 'Vous pouvez arrêter à tout moment. Un compte utilisé en violation de ces conditions peut être suspendu.'],
] as const

export default function TermsPage() {
  return (
    <div className="max-w-3xl mx-auto py-14 px-4 sm:px-6 text-gray-700 leading-relaxed">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Conditions d’utilisation</h1>
      <p className="text-sm text-gray-500 mb-8">Dernière mise à jour : 1 décembre 2026</p>
      {SECTIONS.map(([title, text]) => (
        <section key={title} className="mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">{title}</h2>
          <p>{text}</p>
        </section>
      ))}
      <section>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">Contact</h2>
        <p>{MAKER}, un produit de {COMPANY}. WhatsApp : <a href={WHATSAPP_LINK} className="underline">{WHATSAPP_PHONE}</a> · Tél. : {CALL_PHONES.map((p, i) => <span key={p.href}>{i > 0 ? ' / ' : ''}<a href={p.href} className="underline">{p.label}</a></span>)}</p>
      </section>
    </div>
  )
}
