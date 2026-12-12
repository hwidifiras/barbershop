import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND, COMPANY, MAKER } from '@/lib/brand'
import { LegalPage, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Conditions d’utilisation — ${BRAND}`,
  description: `Conditions d’utilisation de ${BRAND} by ${MAKER}, logiciel de réservation et de gestion pour salons de coiffure et barbiers.`,
  alternates: { canonical: '/terms' },
}

const SECTIONS: LegalSection[] = [
  { title: 'Objet', body: [
    `Ces conditions encadrent l’utilisation de ${BRAND}, logiciel en ligne édité par ${MAKER}, un produit de ${COMPANY} (« nous »). ${BRAND} permet aux salons de coiffure et barbiers (« le salon ») de gérer leurs réservations en ligne, leur agenda, leur caisse, leur kridi et leurs clients.`,
    'Créer un compte ou utiliser le service vaut acceptation de ces conditions.',
  ] },
  { title: 'Le compte du salon', body: [
    ul([
      'Le responsable du salon fournit des informations exactes et garde ses identifiants confidentiels.',
      'Il répond de tout ce qui est fait avec son compte et avec les accès qu’il crée pour ses barbiers, et des droits qu’il leur donne.',
      'Il nous prévient sans attendre s’il pense qu’un accès a été utilisé sans son accord.',
    ]),
  ] },
  { title: 'Les clients du salon et leurs données', body: [
    ul([
      'Le salon est responsable des données de ses propres clients et de l’usage qu’il en fait (appels, messages WhatsApp, rappels).',
      'Il informe ses clients que leur nom et leur numéro servent à la réservation, et respecte la loi tunisienne sur les données personnelles (loi organique n° 2004-63).',
      'Nous traitons ces données uniquement pour faire fonctionner le service, pour le compte du salon. Voir notre politique de confidentialité.',
    ]),
  ] },
  { title: 'Réservations', body: [
    'Une réservation faite sur la page d’un salon est un engagement entre le client et ce salon. Les prix, durées, horaires, annulations et retards relèvent du salon. Nous fournissons l’outil, pas la prestation de coiffure.',
  ] },
  { title: 'Usage interdit', body: [
    ul([
      'Envoyer du spam ou des messages non souhaités aux clients.',
      'Créer de faux comptes, de fausses réservations ou de faux salons.',
      'Tenter d’accéder aux données d’un autre salon, de perturber le service ou d’en contourner les protections.',
      'Copier, revendre ou reproduire le logiciel, sa présentation ou ses textes.',
    ]),
  ] },
  { title: 'Propriété', body: [
    `Le logiciel, les marques « ${BRAND} » et « ${MAKER} », les logos, les écrans et les textes appartiennent à ${COMPANY} ou à ses partenaires. Le salon reçoit un droit d’utilisation personnel, non transférable, pendant la durée de son compte.`,
    'Les données saisies par le salon (ses prestations, ses clients, ses rendez-vous) restent les siennes. Il peut en demander une copie à tout moment.',
  ] },
  { title: 'Disponibilité', body: [
    'Nous faisons notre possible pour que le service reste disponible et sûr, mais nous ne pouvons pas garantir l’absence totale d’interruption, d’erreur ou de panne d’un prestataire (hébergement, internet, téléphone). Des mises à jour peuvent ajouter, modifier ou retirer des fonctions.',
  ] },
  { title: 'Responsabilité', body: [
    ul([
      'Le service est fourni tel quel. Le salon reste seul responsable de sa gestion, de son activité et de ses relations avec ses clients.',
      'Nous ne sommes pas responsables des pertes indirectes : perte de chiffre d’affaires, rendez-vous manqués, perte de clientèle ou d’image.',
      'Dans tous les cas, notre responsabilité totale est limitée aux sommes payées par le salon pour le service au cours des douze derniers mois.',
    ]),
  ] },
  { title: 'Tarifs', body: [
    'Les conditions d’abonnement et les prix sont communiqués au salon avant tout paiement. Une période d’essai ou une offre gratuite peut être modifiée ou arrêtée, avec un préavis raisonnable.',
  ] },
  { title: 'Suspension et fin', body: [
    ul([
      'Le salon peut arrêter à tout moment et demander la suppression de son compte.',
      'Nous pouvons suspendre ou fermer un compte utilisé en violation de ces conditions ou de la loi, après avertissement sauf urgence (fraude, atteinte à d’autres utilisateurs).',
    ]),
  ] },
  { title: 'Modifications', body: [
    'Nous pouvons modifier ces conditions. La date de mise à jour est indiquée en haut de la page. Continuer à utiliser le service après une modification vaut acceptation.',
  ] },
  { title: 'Loi applicable', body: [
    'Ces conditions sont soumises au droit tunisien. En cas de désaccord, nous cherchons d’abord une solution amiable ; à défaut, les tribunaux de Tunis sont compétents.',
  ] },
]

export default function TermsPage() {
  return (
    <LegalPage title="Conditions d’utilisation" updated="12 décembre 2026" sections={SECTIONS}
      intro={<p className="text-sm text-gray-500">Voir aussi la <Link href="/privacy" className="underline">politique de confidentialité</Link> et les <Link href="/mentions-legales" className="underline">mentions légales</Link>.</p>} />
  )
}
