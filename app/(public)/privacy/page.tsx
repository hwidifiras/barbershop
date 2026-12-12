import type { Metadata } from 'next'
import { BRAND, COMPANY, LEGAL, MAKER } from '@/lib/brand'
import { LegalPage, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Politique de confidentialité — ${BRAND}`,
  description: `Comment ${BRAND} (${MAKER}, ${COMPANY}) traite les données des salons, de leurs équipes et de leurs clients, y compris la connexion avec Google.`,
  alternates: { canonical: '/privacy' },
}

const contact = LEGAL.email ? `par e-mail à ${LEGAL.email}, ` : ''

const SECTIONS: LegalSection[] = [
  { title: 'Qui sommes-nous', body: [
    `${BRAND} est un logiciel de réservation en ligne, d’agenda, de caisse et de suivi des clients pour les salons de coiffure et barbiers. Il est édité par ${MAKER}, un produit de ${COMPANY}, société de droit tunisien (voir les mentions légales).`,
    'Cette politique explique quelles données nous traitons, pourquoi, avec qui elles sont partagées et quels sont vos droits.',
  ] },
  { title: 'Deux rôles différents', body: [
    ul([
      <><b>Les comptes des salons</b> (le responsable du salon et ses barbiers) : nous en sommes responsables.</>,
      <><b>Les clients d’un salon</b> (les personnes qui réservent) : chaque salon est responsable des données de ses propres clients. Nous les hébergeons et les traitons uniquement pour le compte du salon et selon ses instructions. Un salon ne voit jamais les clients d’un autre salon.</>,
    ]),
  ] },
  { title: 'Données traitées', body: [
    ul([
      <><b>Responsable du salon</b> : nom, adresse e-mail, mot de passe (enregistré chiffré, jamais lisible par nous), téléphone, informations du salon (nom, adresse, logo, horaires, prestations et prix).</>,
      <><b>Barbiers</b> : nom, identifiant de connexion, photo si le salon l’ajoute, jours de repos et absences.</>,
      <><b>Clients du salon</b> : nom, numéro de téléphone, rendez-vous, prestations, montants payés ou dus (kridi) et notes écrites par le salon.</>,
      <><b>Données techniques</b> : journaux techniques du serveur (adresse IP, date, page demandée) gardés quelques jours pour la sécurité, et, si vous les activez, l’abonnement aux notifications de votre téléphone.</>,
    ]),
  ] },
  { title: 'Connexion avec Google', body: [
    'Si vous choisissez « Continuer avec Google », Google nous transmet uniquement : votre nom, votre adresse e-mail et votre photo de profil (autorisations « openid », « email » et « profile »).',
    ul([
      'Nous les utilisons seulement pour créer votre compte, vous connecter et afficher votre nom dans l’application.',
      'Nous n’avons aucun accès à votre Gmail, vos contacts, votre agenda Google, vos fichiers ou toute autre donnée de votre compte Google.',
      'Ces données ne sont ni vendues, ni louées, ni utilisées pour de la publicité, ni transmises à des tiers, ni utilisées pour entraîner des modèles d’intelligence artificielle.',
      'L’utilisation et le transfert des informations reçues des API Google respectent la Politique relative aux données utilisateur des services d’API Google (Google API Services User Data Policy), y compris les exigences d’utilisation limitée (Limited Use).',
      <>Vous pouvez retirer l’accès à tout moment depuis votre compte Google (<a href="https://myaccount.google.com/permissions" className="underline" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>) et nous demander la suppression de votre compte.</>,
    ]),
  ] },
  { title: 'Pourquoi nous utilisons ces données', body: [
    ul([
      'Faire fonctionner la réservation en ligne, l’agenda, la caisse, le kridi et les clients fidèles.',
      'Permettre au salon de contacter ses clients (par exemple confirmation ou rappel de rendez-vous). Les messages WhatsApp sont envoyés par le salon lui-même, depuis son propre téléphone.',
      'Assurer la sécurité du service et répondre à vos demandes d’assistance.',
    ]),
    'Nous ne vendons aucune donnée, nous n’affichons pas de publicité et nous n’utilisons aucun outil de pistage publicitaire.',
  ] },
  { title: 'Avec qui les données sont partagées', body: [
    'Uniquement avec les prestataires techniques nécessaires au service, qui les traitent pour notre compte :',
    ul([
      'Vercel : hébergement du site (serveurs en Irlande, Union européenne).',
      'Supabase : base de données et connexion des comptes (serveurs en Irlande, Union européenne).',
      'Resend : envoi des e-mails de compte (confirmation d’inscription, mot de passe oublié).',
      'Google : uniquement si vous choisissez « Continuer avec Google ».',
    ]),
    'Nous pouvons aussi communiquer des données si la loi ou une autorité tunisienne compétente l’exige.',
  ] },
  { title: 'Où sont les données', body: [
    'Les données sont hébergées dans l’Union européenne (Irlande), chez les prestataires cités ci-dessus, qui appliquent des règles strictes de protection des données. Les connexions au site sont chiffrées (HTTPS).',
  ] },
  { title: 'Combien de temps', body: [
    ul([
      'Les données d’un salon et de ses clients sont gardées tant que le compte du salon existe.',
      'Un salon peut à tout moment nous demander la suppression d’un client ou de son compte : les données sont alors effacées, sauf ce que la loi nous oblige à garder (par exemple les justificatifs comptables).',
      'Les journaux techniques sont effacés automatiquement après quelques jours.',
    ]),
  ] },
  { title: 'Sécurité', body: [
    ul([
      'Connexions chiffrées, mots de passe enregistrés chiffrés.',
      'Chaque salon n’accède qu’à ses propres données ; chaque barbier ne voit que ce que le salon lui autorise.',
      'Accès techniques limités et copies de sauvegarde régulières.',
    ]),
  ] },
  { title: 'Cookies', body: [
    'Le site n’utilise que les cookies nécessaires à la connexion à votre compte. Aucun cookie publicitaire ni de mesure d’audience.',
  ] },
  { title: 'Vos droits', body: [
    'Conformément à la loi organique n° 2004-63 du 27 juillet 2004 relative à la protection des données à caractère personnel, vous pouvez demander l’accès à vos données, leur correction ou leur suppression, et vous opposer à leur traitement.',
    ul([
      'Client d’un salon : adressez-vous d’abord à votre salon. Vous pouvez aussi nous contacter, nous transmettrons votre demande au salon.',
      `Responsable de salon ou barbier : contactez-nous ${contact}ou par WhatsApp (coordonnées ci-dessous).`,
    ]),
    'Vous pouvez également saisir l’Instance nationale de protection des données personnelles (INPDP).',
  ] },
  { title: 'Modifications', body: [
    'Nous pouvons mettre à jour cette politique. La date de mise à jour est indiquée en haut de la page ; en cas de changement important, les salons sont prévenus dans l’application.',
  ] },
]

export default function PrivacyPage() {
  return <LegalPage title="Politique de confidentialité" updated="12 décembre 2026" sections={SECTIONS} />
}
