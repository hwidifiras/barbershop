import type { Metadata } from 'next'
import { BRAND, COMPANY, CALL_PHONES, WHATSAPP_LINK, WHATSAPP_PHONE, MAKER } from '@/lib/brand'

export const metadata: Metadata = { title: `Confidentialité — ${BRAND}` }

const SECTIONS = [
  ['Qui', `${BRAND} est proposé par ${MAKER}. Chaque salon utilise le service pour gérer ses propres clients.`],
  ['Données traitées', 'Pour le salon : nom, adresse e-mail ou identifiant, informations du salon et de l’équipe. Pour les clients : nom, numéro de téléphone, rendez-vous, achats et crédits.'],
  ['Pourquoi', 'Uniquement pour faire fonctionner la réservation, l’agenda, la caisse et les rappels. Les données ne sont pas vendues.'],
  ['Où', 'Les données sont hébergées chez nos prestataires techniques (Vercel pour le site, Supabase pour la base de données).'],
  ['Notifications', 'Les notifications sur téléphone ne sont envoyées que si vous les activez, et peuvent être désactivées à tout moment.'],
  ['Vos droits', 'Un client peut demander à son salon de consulter, corriger ou supprimer ses données. Un salon peut nous demander la même chose pour son compte.'],
] as const

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl mx-auto py-14 px-4 sm:px-6 text-gray-700 leading-relaxed">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Confidentialité</h1>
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
