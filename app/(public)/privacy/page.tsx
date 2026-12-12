import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND, COMPANY, MAKER } from '@/lib/brand'
import { ContactLine, LegalPage, note, table, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Politique de confidentialité — ${BRAND}`,
  description: `Comment ${COMPANY}, éditeur de ${BRAND} by ${MAKER}, collecte, utilise et protège les données des salons, de leurs équipes et de leurs clients, y compris la connexion avec Google.`,
  alternates: { canonical: '/privacy' },
}

const SUMMARY = [
  'Nous collectons uniquement les données nécessaires pour faire fonctionner la réservation, l’agenda, la caisse et le suivi des clients.',
  'Nous ne vendons jamais vos données et n’affichons aucune publicité.',
  'Chaque salon reste maître des données de ses propres clients ; un salon ne voit jamais les clients d’un autre.',
  'Avec « Continuer avec Google », nous recevons seulement votre nom, votre e-mail et votre photo de profil.',
  'Les données sont hébergées dans des centres de données sécurisés situés dans l’Union européenne.',
  'Vous pouvez à tout moment consulter, corriger, exporter ou supprimer vos données.',
]

const SECTIONS: LegalSection[] = [
  { id: 'preambule', title: 'Préambule', body: [
    `${BRAND} by ${MAKER} (le « Service ») est une solution en ligne de réservation, d’agenda, de caisse, de crédit client (kridi) et de fidélisation destinée aux salons de coiffure, barbiers et instituts. Le Service a été conçu et développé par ${COMPANY}, société tunisienne de services informatiques et d’édition de logiciels, qui en est propriétaire (« ${COMPANY} », « nous »).`,
    'La protection des données personnelles est au cœur de notre métier. La présente politique décrit, de manière claire et complète, quelles données nous traitons, pour quelles raisons, sur quelle base, avec qui elles sont partagées, combien de temps elles sont conservées et comment exercer vos droits.',
    'Elle est établie conformément à la loi organique tunisienne n° 2004-63 du 27 juillet 2004 relative à la protection des données à caractère personnel et s’inspire des meilleures pratiques internationales, notamment le Règlement général sur la protection des données (RGPD) de l’Union européenne.',
  ] },
  { id: 'champ', title: 'Champ d’application', body: [
    'Cette politique s’applique :',
    ul([
      'au site we-discipline.com et à ses sous-domaines ;',
      'à l’application web et à l’application installée sur l’écran d’accueil du téléphone (espace salon, espace barbier) ;',
      'aux pages publiques de réservation des salons (par exemple we-discipline.com/book/nom-du-salon) ;',
      'à nos échanges avec vous (assistance, WhatsApp, téléphone, e-mail).',
    ]),
    'Elle ne s’applique pas aux sites ou services de tiers vers lesquels le Service peut renvoyer (par exemple WhatsApp ou Google Maps), qui ont leurs propres politiques.',
  ] },
  { id: 'roles', title: 'Qui est responsable de quelles données', body: [
    table(['Personnes concernées', 'Rôle de ' + COMPANY, 'Explication'], [
      [<b key="a">Responsables de salon et leurs barbiers</b>, 'Responsable du traitement', 'Nous décidons pourquoi et comment ces données sont traitées pour fournir le Service.'],
      [<b key="b">Clients des salons</b>, 'Sous-traitant', 'Chaque salon est responsable des données de ses propres clients. Nous les traitons uniquement pour son compte et selon ses instructions (voir l’Accord de traitement des données).'],
      [<b key="c">Visiteurs du site</b>, 'Responsable du traitement', 'Données techniques minimales nécessaires à la sécurité et au bon fonctionnement du site.'],
    ]),
    note(<>Si vous êtes client d’un salon et souhaitez exercer vos droits, vous pouvez vous adresser directement au salon ou à nous : nous transmettrons votre demande au salon concerné et l’aiderons à y répondre.</>),
  ] },
  { id: 'donnees', title: 'Données que nous collectons', body: [
    table(['Catégorie', 'Exemples de données'], [
      ['Compte du responsable de salon', 'Nom, adresse e-mail, mot de passe (stocké sous forme chiffrée irréversible, jamais lisible par nous), numéro de téléphone.'],
      ['Informations du salon', 'Nom commercial, adresse, logo, photos, horaires, prestations, durées, prix, règles de réservation, réglages.'],
      ['Équipe (barbiers)', 'Nom, identifiant de connexion, photo si le salon l’ajoute, planning, jours de repos, absences, droits d’accès, chiffre d’affaires réalisé.'],
      ['Clients du salon', 'Nom, numéro de téléphone, historique des rendez-vous, prestations choisies, montants payés ou restant dus (kridi), préférences et notes saisies par le salon, statut de client fidèle.'],
      ['Activité dans le Service', 'Rendez-vous, encaissements, dépenses, clôtures de caisse, messages envoyés, actions effectuées (date, heure, auteur) pour la traçabilité.'],
      ['Données techniques', 'Adresse IP, type d’appareil et de navigateur, pages consultées, date et heure, journaux d’erreurs, abonnement aux notifications du téléphone si vous l’activez.'],
      ['Échanges avec nous', 'Messages et informations que vous nous transmettez lors d’une demande d’assistance ou commerciale.'],
    ]),
    'Nous ne collectons aucune donnée dite sensible (santé, opinions, religion, données biométriques) et nous demandons aux salons de ne pas en saisir dans les notes.',
    'Nous ne collectons pas de données bancaires : le Service n’encaisse aucun paiement en ligne de la part des clients des salons.',
  ] },
  { id: 'sources', title: 'D’où viennent les données', body: [
    ul([
      'Directement de vous, lorsque vous créez un compte, configurez votre salon ou utilisez le Service.',
      'Du salon, qui saisit les informations de ses barbiers et de ses clients.',
      'Des clients eux-mêmes, lorsqu’ils réservent en ligne sur la page d’un salon.',
      'De Google, uniquement si vous choisissez « Continuer avec Google » (voir la section suivante).',
      'Automatiquement, par votre appareil, pour les données techniques.',
    ]),
  ] },
  { id: 'google', title: 'Connexion avec Google', body: [
    'Le Service propose la connexion avec un compte Google. Si vous choisissez « Continuer avec Google », Google nous transmet uniquement, avec votre accord : votre nom, votre adresse e-mail et votre photo de profil (autorisations « openid », « email » et « profile »).',
    ul([
      'Ces informations servent uniquement à créer votre compte, à vous identifier lors de la connexion et à afficher votre nom dans l’application.',
      'Nous n’avons aucun accès à votre Gmail, à vos contacts, à votre agenda Google, à vos fichiers Google Drive ni à aucune autre donnée de votre compte Google.',
      'Ces données ne sont ni vendues, ni louées, ni utilisées à des fins publicitaires, ni transmises à des tiers, sauf obligation légale.',
      'Elles ne sont pas utilisées pour développer, améliorer ou entraîner des modèles d’intelligence artificielle ou d’apprentissage automatique généralistes.',
      'Aucune personne de notre équipe ne les consulte, sauf avec votre accord explicite (par exemple pour une demande d’assistance), pour des raisons de sécurité ou si la loi l’exige.',
    ]),
    note(<>L’utilisation et le transfert vers toute autre application des informations reçues des API Google respectent la <a href="https://developers.google.com/terms/api-services-user-data-policy" className="underline" target="_blank" rel="noopener noreferrer">Politique relative aux données utilisateur des services d’API Google</a>, y compris les exigences d’utilisation limitée (Limited Use).</>),
    <>Vous pouvez retirer cet accès à tout moment depuis <a href="https://myaccount.google.com/permissions" className="underline" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>, et nous demander la suppression de votre compte.</>,
  ] },
  { id: 'finalites', title: 'Pourquoi nous utilisons les données et sur quelle base', body: [
    table(['Finalité', 'Base juridique'], [
      ['Créer et gérer les comptes, permettre la connexion', 'Exécution du contrat'],
      ['Fournir le Service : réservations en ligne, agenda, caisse, kridi, clients fidèles, statistiques du salon', 'Exécution du contrat'],
      ['Permettre au salon de confirmer, rappeler ou déplacer un rendez-vous', 'Exécution du contrat (pour le compte du salon)'],
      ['Envoyer les e-mails indispensables au compte (confirmation, mot de passe oublié, informations importantes)', 'Exécution du contrat'],
      ['Assurer la sécurité, prévenir la fraude et les abus, corriger les erreurs', 'Intérêt légitime'],
      ['Améliorer le Service et développer de nouvelles fonctionnalités', 'Intérêt légitime'],
      ['Répondre aux demandes d’assistance', 'Exécution du contrat / intérêt légitime'],
      ['Facturation, comptabilité et obligations légales', 'Obligation légale'],
      ['Vous informer des nouveautés du Service', 'Consentement ou intérêt légitime ; vous pouvez refuser à tout moment'],
    ]),
  ] },
  { id: 'amelioration', title: 'Amélioration du Service', body: [
    'Pour rendre le Service plus simple, plus rapide et plus utile, nous analysons la manière dont il est utilisé : fonctionnalités les plus utilisées, étapes où les utilisateurs rencontrent des difficultés, erreurs techniques, temps de chargement, tendances générales de réservation.',
    ul([
      'Ces analyses sont réalisées à partir de données agrégées, statistiques ou pseudonymisées, à l’intérieur de notre propre infrastructure, sans outil publicitaire ni traceur tiers.',
      'Elles servent exclusivement à améliorer et à faire évoluer les fonctionnalités du Service lui-même (par exemple proposer de meilleurs créneaux, simplifier un écran, prévenir une erreur).',
      'Les données des clients d’un salon ne sont jamais partagées avec un autre salon, ni utilisées pour démarcher ces clients.',
      'Les données reçues de Google ne sont pas utilisées à cette fin.',
    ]),
  ] },
  { id: 'jamais', title: 'Ce que nous ne faisons jamais', body: [
    ul([
      'Vendre, louer ou échanger des données personnelles.',
      'Afficher de la publicité ou utiliser des traceurs publicitaires.',
      'Contacter les clients d’un salon pour notre propre compte.',
      'Donner à un salon l’accès aux clients d’un autre salon.',
      'Prendre des décisions produisant des effets juridiques fondées uniquement sur un traitement automatisé.',
    ]),
  ] },
  { id: 'destinataires', title: 'Qui peut accéder aux données', body: [
    ul([
      <><b>Le salon</b> : le responsable du salon accède aux données de son salon ; chaque barbier n’accède qu’aux informations permises par les droits que le responsable lui a donnés.</>,
      <><b>Notre équipe</b> : un nombre restreint de personnes habilitées, soumises à la confidentialité, uniquement lorsque c’est nécessaire (assistance, maintenance, sécurité).</>,
      <><b>Nos prestataires techniques</b> : hébergement et infrastructure cloud, base de données et authentification, envoi d’e-mails transactionnels, et Google pour la connexion si vous la choisissez. Ils agissent sur nos instructions, sont tenus par contrat à la confidentialité et à la sécurité et ne peuvent pas utiliser les données pour leur propre compte.</>,
      <><b>Les autorités</b> : lorsque la loi ou une décision d’une autorité tunisienne compétente l’exige.</>,
      <><b>En cas d’opération sur la société</b> (fusion, acquisition, cession d’activité) : les données pourront être transférées au repreneur, qui sera tenu par des engagements équivalents ; vous en serez informé.</>,
    ]),
  ] },
  { id: 'localisation', title: 'Où sont hébergées les données', body: [
    'Les données du Service sont hébergées par des fournisseurs d’infrastructure cloud de premier plan, dans des centres de données situés dans l’Union européenne (Irlande), qui offrent un niveau de protection élevé et reconnu.',
    'Ces transferts hors de Tunisie sont encadrés par des garanties contractuelles appropriées, dans le respect de la loi organique n° 2004-63.',
  ] },
  { id: 'conservation', title: 'Combien de temps nous conservons les données', body: [
    table(['Données', 'Durée de conservation'], [
      ['Compte du salon et de ses barbiers', 'Pendant toute la durée d’utilisation du Service, puis suppression dans les 90 jours suivant la fermeture du compte (sauf obligation légale).'],
      ['Données des clients d’un salon', 'Tant que le salon utilise le Service, ou jusqu’à ce que le salon les supprime ; suppression avec le compte du salon.'],
      ['Données de facturation', 'Durée imposée par la législation fiscale et comptable tunisienne (en principe 10 ans).'],
      ['Journaux techniques et de sécurité', 'Quelques jours à 12 mois au maximum, selon leur nature.'],
      ['Échanges avec l’assistance', '3 ans après le dernier échange.'],
    ]),
    'À l’issue de ces durées, les données sont supprimées ou rendues définitivement anonymes.',
  ] },
  { id: 'securite', title: 'Sécurité des données', body: [
    'Nous mettons en œuvre des mesures techniques et organisationnelles adaptées pour protéger les données contre la perte, l’accès non autorisé, la modification ou la divulgation :',
    ul([
      'chiffrement des échanges (HTTPS / TLS) et chiffrement des données stockées ;',
      'mots de passe protégés par un hachage irréversible ;',
      'cloisonnement strict entre les salons au niveau de la base de données ;',
      'droits d’accès différenciés (responsable, barbier) et contrôle de chaque action côté serveur ;',
      'copies de sauvegarde régulières et environnement de test séparé de l’environnement de production ;',
      'accès internes limités et réservés au personnel habilité.',
    ]),
    'Aucun système n’étant infaillible, nous vous recommandons de choisir un mot de passe robuste, de ne pas le partager et de nous signaler sans délai toute utilisation suspecte de votre compte.',
  ] },
  { id: 'violation', title: 'Incident de sécurité', body: [
    'En cas de violation de données susceptible de présenter un risque pour les personnes concernées, nous prenons immédiatement les mesures nécessaires pour la contenir, nous informons les salons concernés dans les meilleurs délais et, lorsque la loi l’exige, l’autorité compétente.',
  ] },
  { id: 'cookies', title: 'Cookies et stockage local', body: [
    <>Le Service utilise uniquement des cookies et un stockage local strictement nécessaires (connexion, sécurité, préférences). Aucun cookie publicitaire ni outil de mesure d’audience tiers n’est utilisé. Détails dans la <Link href="/cookies" className="underline">Politique cookies</Link>.</>,
  ] },
  { id: 'droits', title: 'Vos droits', body: [
    'Conformément à la loi organique n° 2004-63, vous disposez des droits suivants sur vos données :',
    ul([
      <><b>Accès</b> : savoir quelles données nous détenons sur vous et en obtenir une copie.</>,
      <><b>Rectification</b> : faire corriger des données inexactes ou incomplètes.</>,
      <><b>Opposition</b> : vous opposer, pour des raisons légitimes, à un traitement, et à tout moment à la prospection.</>,
      <><b>Suppression</b> : demander l’effacement de vos données lorsqu’elles ne sont plus nécessaires.</>,
      <><b>Portabilité</b> : obtenir les données de votre salon dans un format courant et réutilisable.</>,
      <><b>Retrait du consentement</b> : à tout moment, lorsque le traitement repose sur votre consentement.</>,
    ]),
    <ContactLine key="c" />,
    'Nous répondons dans un délai d’un mois au maximum. Pour protéger vos données, nous pouvons vous demander de justifier de votre identité. Vous pouvez également introduire une réclamation auprès de l’Instance nationale de protection des données personnelles (INPDP).',
  ] },
  { id: 'mineurs', title: 'Mineurs', body: [
    'Les comptes salon et barbier sont réservés aux personnes majeures agissant dans un cadre professionnel. La réservation d’un rendez-vous pour un mineur doit être effectuée par un parent ou un représentant légal.',
  ] },
  { id: 'modifications', title: 'Modifications de cette politique', body: [
    'Nous pouvons faire évoluer cette politique pour refléter les évolutions du Service ou de la réglementation. La date de mise à jour figure en haut de la page. En cas de changement important, les responsables de salon seront informés dans l’application ou par e-mail avant son entrée en vigueur.',
  ] },
  { id: 'contact', title: 'Nous contacter', body: [
    `Pour toute question relative à cette politique ou à vos données, contactez ${COMPANY}, éditeur de ${BRAND} by ${MAKER} :`,
    <ContactLine key="c" />,
  ] },
]

export default function PrivacyPage() {
  return (
    <LegalPage doc="privacy" title="Politique de confidentialité" summary={SUMMARY} sections={SECTIONS}
      lead={`Comment ${COMPANY} collecte, utilise et protège les données des salons, de leurs équipes et de leurs clients sur ${BRAND} by ${MAKER}.`} />
  )
}
