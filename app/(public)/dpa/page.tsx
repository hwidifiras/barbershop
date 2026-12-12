import type { Metadata } from 'next'
import { BRAND, COMPANY, MAKER } from '@/lib/brand'
import { ContactLine, LegalPage, table, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Accord de traitement des données — ${BRAND}`,
  description: `Engagements de ${COMPANY}, sous-traitant, envers les salons qui utilisent ${BRAND} by ${MAKER} pour les données de leurs clients.`,
  alternates: { canonical: '/dpa' },
}

const SUMMARY = [
  'Le salon est responsable des données de ses clients ; nous les traitons uniquement pour lui.',
  'Nous ne les utilisons jamais pour notre propre compte, ne les vendons pas et ne contactons pas vos clients.',
  'Confidentialité, sécurité, aide pour répondre aux demandes de vos clients, alerte en cas d’incident.',
  'À la fin du contrat, vous récupérez vos données, puis nous les supprimons.',
]

const SECTIONS: LegalSection[] = [
  { id: 'objet', title: 'Objet', body: [
    `Le présent accord fait partie des Conditions générales d’utilisation. Il définit les conditions dans lesquelles ${COMPANY} (le « Sous-traitant ») traite des données personnelles pour le compte du Salon (le « Responsable du traitement ») dans le cadre du Service ${BRAND} by ${MAKER}, conformément à la loi organique n° 2004-63 et aux bonnes pratiques internationales.`,
  ] },
  { id: 'description', title: 'Description du traitement', body: [
    table(['Élément', 'Description'], [
      ['Nature', 'Hébergement, enregistrement, organisation, consultation, modification, affichage et suppression de données.'],
      ['Finalité', 'Fournir au Salon le Service : réservation en ligne, agenda, caisse, kridi, suivi et fidélisation des clients.'],
      ['Personnes concernées', 'Clients finaux du Salon ; membres de l’équipe du Salon.'],
      ['Données', 'Identité (nom), téléphone, rendez-vous, prestations, montants payés ou dus, notes du Salon, planning de l’équipe.'],
      ['Durée', 'Pendant l’utilisation du Service, puis selon la clause « Fin du contrat ».'],
    ]),
  ] },
  { id: 'engagements', title: 'Engagements du Sous-traitant', body: [
    ul([
      'Traiter les données uniquement sur instruction documentée du Salon (les réglages et actions effectués dans le Service valent instructions), et l’informer si une instruction lui paraît illicite.',
      'Ne pas utiliser les données pour son propre compte, ne pas les vendre et ne pas contacter les clients du Salon, sauf pour des statistiques agrégées et anonymisées servant à améliorer le Service.',
      'Garantir la confidentialité : seules des personnes habilitées et tenues au secret accèdent aux données, et uniquement si nécessaire.',
      'Mettre en œuvre des mesures de sécurité adaptées (chiffrement, cloisonnement entre salons, contrôle des accès, sauvegardes).',
      'Aider le Salon à répondre aux demandes d’exercice des droits de ses clients (accès, rectification, suppression, opposition).',
      'Notifier au Salon toute violation de données le concernant dans les meilleurs délais après en avoir eu connaissance, avec les informations utiles.',
      'Mettre à la disposition du Salon les informations nécessaires pour démontrer le respect du présent accord.',
    ]),
  ] },
  { id: 'sous-traitants', title: 'Sous-traitants ultérieurs', body: [
    'Le Salon autorise le Sous-traitant à faire appel à des prestataires techniques pour l’hébergement et l’infrastructure cloud, la base de données et l’authentification, ainsi que l’envoi d’e-mails transactionnels. Ces prestataires sont soumis à des obligations de confidentialité et de sécurité au moins équivalentes. Les données sont hébergées dans l’Union européenne (Irlande).',
    'Le Sous-traitant informe le Salon de tout changement important de prestataire ; le Salon peut s’y opposer pour un motif légitime en résiliant le Service.',
  ] },
  { id: 'salon', title: 'Engagements du Salon', body: [
    ul([
      'Disposer d’une base légale pour collecter et traiter les données de ses clients et les informer de ce traitement.',
      'Ne saisir que des données pertinentes et non excessives, et aucune donnée sensible.',
      'Accomplir, le cas échéant, les formalités qui lui incombent auprès de l’Instance nationale de protection des données personnelles (INPDP).',
      'Gérer les accès de son équipe et retirer ceux des personnes qui la quittent.',
    ]),
  ] },
  { id: 'fin', title: 'Fin du contrat', body: [
    'À la fin du Service, le Salon peut demander l’export de ses données pendant 30 jours. Passé ce délai, le Sous-traitant supprime les données, y compris les copies, dans un délai raisonnable, sauf obligation légale de conservation.',
  ] },
  { id: 'contact', title: 'Contact', body: [<ContactLine key="c" />] },
]

export default function DpaPage() {
  return (
    <LegalPage doc="dpa" title="Accord de traitement des données" summary={SUMMARY} sections={SECTIONS}
      lead={`Nos engagements de sous-traitant envers chaque salon pour les données de ses clients et de son équipe.`} />
  )
}
