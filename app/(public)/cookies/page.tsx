import type { Metadata } from 'next'
import { BRAND, COMPANY, MAKER } from '@/lib/brand'
import { ContactLine, LegalPage, table, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Politique cookies — ${BRAND}`,
  description: `Cookies et stockage local utilisés par ${BRAND} by ${MAKER} : uniquement ce qui est nécessaire, aucune publicité.`,
  alternates: { canonical: '/cookies' },
}

const SUMMARY = [
  'Uniquement des cookies strictement nécessaires : connexion, sécurité, préférences.',
  'Aucun cookie publicitaire, aucun outil de mesure d’audience tiers, aucun pistage entre sites.',
  'Aucun bandeau de consentement n’est donc nécessaire.',
]

const SECTIONS: LegalSection[] = [
  { id: 'definition', title: 'Qu’est-ce qu’un cookie ?', body: [
    'Un cookie est un petit fichier enregistré par le navigateur sur votre appareil lorsque vous visitez un site. Le « stockage local » est une technologie voisine qui permet de garder des informations sur votre appareil. Ils servent par exemple à rester connecté ou à mémoriser un choix.',
  ] },
  { id: 'utilises', title: 'Ce que nous utilisons', body: [
    table(['Nom / type', 'Finalité', 'Durée'], [
      ['Cookies de session (connexion)', 'Vous garder connecté à votre espace salon ou barbier de manière sécurisée.', 'Durée de la session, renouvelée tant que vous restez connecté'],
      ['Cookies de sécurité', 'Protéger les formulaires et les comptes contre les abus.', 'Session'],
      ['Stockage local : préférences', 'Mémoriser des choix d’affichage (par exemple une aide déjà fermée, un guide de démarrage terminé).', 'Jusqu’à ce que vous les effaciez'],
      ['Stockage local : page de réservation', 'Pré-remplir votre nom et votre téléphone lors de votre prochaine réservation dans le même salon, sur votre propre appareil.', 'Jusqu’à ce que vous les effaciez'],
      ['Notifications (si activées)', 'Recevoir les alertes de nouveaux rendez-vous sur votre téléphone.', 'Jusqu’à désactivation'],
    ]),
    'Ces éléments sont strictement nécessaires au fonctionnement du Service ou demandés par vous ; ils ne nécessitent pas de consentement préalable.',
  ] },
  { id: 'non', title: 'Ce que nous n’utilisons pas', body: [
    ul([
      'Aucun cookie publicitaire ou de reciblage.',
      'Aucun outil de mesure d’audience tiers.',
      'Aucun bouton de réseau social qui déposerait des traceurs.',
      'Aucune revente ni partage de ces informations.',
    ]),
  ] },
  { id: 'tiers', title: 'Services tiers', body: [
    'Si vous choisissez « Continuer avec Google », ou si vous ouvrez un lien vers WhatsApp ou une carte, ces services peuvent déposer leurs propres cookies selon leurs propres politiques, une fois que vous êtes sur leur site.',
  ] },
  { id: 'gerer', title: 'Gérer ou supprimer', body: [
    'Vous pouvez supprimer les cookies et le stockage local à tout moment depuis les réglages de votre navigateur (rubrique « Confidentialité » ou « Données de site »). Les bloquer peut empêcher la connexion à votre espace.',
  ] },
  { id: 'contact', title: 'Contact', body: [
    `Ce site est édité par ${COMPANY}.`,
    <ContactLine key="c" />,
  ] },
]

export default function CookiesPage() {
  return (
    <LegalPage doc="cookies" title="Politique cookies" summary={SUMMARY} sections={SECTIONS}
      lead="Les seuls cookies et données enregistrés sur votre appareil sont ceux nécessaires au fonctionnement du Service." />
  )
}
