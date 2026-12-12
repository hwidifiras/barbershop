import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND, COMPANY, MAKER } from '@/lib/brand'
import { ContactLine, LegalPage, note, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Conditions générales d’utilisation — ${BRAND}`,
  description: `Conditions générales d’utilisation et de service de ${BRAND} by ${MAKER}, logiciel en ligne de réservation et de gestion pour salons, édité par ${COMPANY}.`,
  alternates: { canonical: '/terms' },
}

const SUMMARY = [
  `${BRAND} est un logiciel en ligne conçu, développé et détenu par ${COMPANY}. Vous en obtenez un droit d’utilisation, pas la propriété.`,
  'Le salon reste propriétaire de ses données et de celles de ses clients, et peut les récupérer.',
  'Un rendez-vous est un engagement entre le client et le salon ; nous fournissons l’outil.',
  'Utilisation loyale : pas de faux salons, pas de spam, pas de copie ni de revente du logiciel.',
  'Notre responsabilité est limitée, dans les conditions prévues ci-dessous.',
  'Droit tunisien ; tribunaux de Tunis.',
]

const SECTIONS: LegalSection[] = [
  { id: 'definitions', title: 'Définitions', body: [
    ul([
      <><b>« Éditeur », « nous »</b> : {COMPANY}, société tunisienne de services informatiques et d’édition de logiciels, qui a conçu, développé et détient le Service.</>,
      <><b>« Service »</b> : la solution logicielle en ligne {BRAND} by {MAKER} (site, application web, application installée sur téléphone, pages de réservation), ainsi que ses mises à jour.</>,
      <><b>« Salon », « Client professionnel »</b> : le professionnel (salon de coiffure, barbier, institut…) qui crée un compte et utilise le Service pour son activité.</>,
      <><b>« Utilisateur »</b> : toute personne qui accède au Service : responsable du salon, barbier ou membre de l’équipe, client final.</>,
      <><b>« Client final »</b> : la personne qui réserve un rendez-vous auprès d’un Salon via le Service.</>,
      <><b>« Données du Salon »</b> : les informations saisies dans le Service par le Salon ou pour son compte, y compris les données de ses Clients finaux.</>,
    ]),
  ] },
  { id: 'objet', title: 'Objet et acceptation', body: [
    'Les présentes conditions générales (les « Conditions ») définissent les règles d’accès et d’utilisation du Service ainsi que les droits et obligations de l’Éditeur et des Utilisateurs.',
    'La création d’un compte, la réservation d’un rendez-vous ou toute utilisation du Service vaut acceptation pleine et entière des Conditions, de la Politique de confidentialité et, pour les Salons, de l’Accord de traitement des données. Des conditions particulières (offre commerciale, devis, bon de commande) peuvent compléter les Conditions ; en cas de contradiction, les conditions particulières prévalent.',
  ] },
  { id: 'service', title: 'Description du Service', body: [
    'Le Service permet notamment au Salon :',
    ul([
      'de publier une page de réservation en ligne et de recevoir des rendez-vous 24 h/24 ;',
      'de gérer son agenda, son équipe, ses horaires, ses prestations et ses prix ;',
      'd’enregistrer les encaissements, dépenses, clôtures de caisse et crédits clients (kridi) ;',
      'de suivre ses clients, ses clients fidèles et ses statistiques ;',
      'de préparer des messages (confirmation, rappel) envoyés par le Salon depuis ses propres outils (par exemple WhatsApp).',
    ]),
    'Le Service est un outil de gestion. Il ne constitue ni un logiciel de caisse certifié, ni un outil comptable ou fiscal, et ne remplace pas les obligations comptables et fiscales du Salon.',
  ] },
  { id: 'compte', title: 'Inscription et compte', body: [
    ul([
      'Le compte salon est réservé aux professionnels majeurs disposant de la capacité de contracter.',
      'Le Salon fournit des informations exactes, complètes et à jour, et les met à jour en cas de changement.',
      'Les identifiants sont personnels et confidentiels. Le Salon est responsable de toute utilisation de son compte et doit nous signaler sans délai toute utilisation non autorisée.',
      'Le Salon peut créer des accès pour ses barbiers et leur attribuer des droits. Il répond des actions réalisées avec ces accès et des droits qu’il accorde, et retire l’accès d’un membre qui quitte l’équipe.',
    ]),
  ] },
  { id: 'tarifs', title: 'Tarifs, essai et paiement', body: [
    'Le Service peut être proposé gratuitement pendant une période d’essai ou de lancement, puis sous forme d’abonnement payant selon l’offre communiquée au Salon. Les prix sont indiqués en dinars tunisiens, hors taxes sauf mention contraire.',
    'L’abonnement est payable d’avance selon la périodicité choisie. En cas de retard de paiement, après un rappel resté sans effet pendant 15 jours, l’Éditeur peut suspendre l’accès au Service jusqu’au paiement, sans que les Données du Salon soient supprimées pendant cette période.',
    'Toute période commencée est due. Les tarifs peuvent évoluer ; tout changement est annoncé au moins 30 jours à l’avance et s’applique à la période suivante. Le Salon qui refuse le nouveau tarif peut résilier avant son entrée en vigueur.',
  ] },
  { id: 'obligations', title: 'Obligations du Salon', body: [
    ul([
      'Utiliser le Service conformément à sa destination, aux Conditions et aux lois en vigueur.',
      'Disposer d’une base légale pour traiter les données de ses Clients finaux et les informer de ce traitement.',
      'Saisir des informations exactes (prestations, prix, horaires) et honorer les rendez-vous acceptés ou prévenir le client en cas d’empêchement.',
      'Ne saisir aucune donnée sensible ou excessive dans les notes clients.',
      'Disposer d’un matériel, d’un navigateur à jour et d’une connexion internet adaptés.',
      'Conserver, si nécessaire, ses propres copies des informations importantes pour son activité.',
    ]),
  ] },
  { id: 'donnees-salon', title: 'Données du Salon', body: [
    'Le Salon reste seul propriétaire des Données du Salon. Il en est responsable au sens de la loi organique n° 2004-63 ; l’Éditeur agit comme sous-traitant, uniquement pour fournir le Service et selon les instructions du Salon, dans les conditions de l’Accord de traitement des données.',
    'Le Salon accorde à l’Éditeur le droit d’héberger, de copier, de traiter et d’afficher les Données du Salon dans la seule mesure nécessaire pour fournir, sécuriser, maintenir et améliorer le Service.',
    'L’Éditeur peut produire et exploiter des statistiques agrégées et anonymisées issues de l’utilisation du Service (qui ne permettent d’identifier ni un Salon ni une personne) afin d’améliorer le Service et de développer de nouvelles fonctionnalités. Ces statistiques appartiennent à l’Éditeur.',
  ] },
  { id: 'reservations', title: 'Rendez-vous et relation Salon – Client final', body: [
    'Le rendez-vous réservé via le Service est un engagement direct entre le Client final et le Salon. Le Salon est seul responsable des prestations, de leur qualité, de leurs prix, de leur paiement, des retards, annulations, absences et de toute réclamation du Client final.',
    'L’Éditeur fournit l’outil technique de réservation : il n’est pas partie au contrat entre le Salon et le Client final et n’intervient pas dans le paiement des prestations.',
    'Le Client final s’engage à fournir un nom et un numéro de téléphone exacts, à se présenter à l’heure ou à prévenir le Salon en cas d’empêchement. Le Salon peut refuser ou annuler les réservations abusives.',
  ] },
  { id: 'interdits', title: 'Usages interdits', body: [
    'Il est strictement interdit :',
    ul([
      'de créer de faux salons, de fausses réservations ou d’usurper l’identité d’un tiers ;',
      'd’envoyer des messages non sollicités (spam) ou d’utiliser les données des Clients finaux à d’autres fins que la relation avec le Salon ;',
      'de copier, reproduire, décompiler, désassembler, ou tenter d’extraire le code source du Service ;',
      'de revendre, sous-louer ou mettre le Service à disposition d’un tiers sans accord écrit de l’Éditeur ;',
      'd’extraire massivement des données (robots, aspiration), de tester la sécurité sans autorisation, de contourner les mesures de protection ou de perturber le Service ;',
      'd’utiliser le Service pour développer ou alimenter un produit concurrent ;',
      'de publier des contenus illicites, trompeurs, injurieux ou portant atteinte aux droits de tiers.',
    ]),
    'Tout manquement peut entraîner la suspension immédiate du compte, sans préjudice de dommages et intérêts.',
  ] },
  { id: 'propriete', title: 'Propriété intellectuelle', body: [
    `Le Service, son code source et objet, son architecture, ses bases de données, ses écrans, son design, ses textes, ses logos, ainsi que les marques et noms ${BRAND}, ${MAKER} et ${COMPANY}, sont et demeurent la propriété exclusive de ${COMPANY}. Ils sont protégés par la législation tunisienne et les conventions internationales relatives à la propriété intellectuelle.`,
    'Les Conditions ne transfèrent aucun droit de propriété. L’Éditeur accorde au Salon un droit personnel, non exclusif, non transférable et révocable d’utiliser le Service, pour ses besoins professionnels internes, pendant la durée de son abonnement.',
    'Toute reproduction, représentation, adaptation ou exploitation non autorisée, totale ou partielle, constitue une contrefaçon susceptible de poursuites.',
  ] },
  { id: 'contenus', title: 'Contenus du Salon et suggestions', body: [
    'Le Salon garantit disposer des droits sur les contenus qu’il publie (nom, logo, photos, textes) et autorise l’Éditeur à les afficher sur sa page de réservation et dans le Service.',
    'Les idées, suggestions et retours transmis par les Utilisateurs pour améliorer le Service peuvent être librement utilisés par l’Éditeur, sans contrepartie.',
  ] },
  { id: 'disponibilite', title: 'Disponibilité, maintenance et évolution', body: [
    'L’Éditeur met en œuvre les moyens raisonnables pour assurer l’accès au Service 24 h/24 et 7 j/7 (obligation de moyens). L’accès peut être interrompu pour maintenance, mise à jour, incident ou raison de sécurité ; les maintenances planifiées sont, autant que possible, réalisées en dehors des heures d’affluence.',
    'L’Éditeur fait évoluer le Service en permanence : il peut ajouter, modifier ou retirer des fonctionnalités, à condition de ne pas supprimer sans préavis une fonctionnalité essentielle pour laquelle le Salon a souscrit.',
    'L’Éditeur ne répond pas des interruptions dues aux réseaux de télécommunication, au matériel du Salon ou à des services tiers (WhatsApp, Google, opérateurs).',
  ] },
  { id: 'assistance', title: 'Assistance', body: [
    'Une assistance est proposée par WhatsApp, téléphone ou e-mail, aux jours et heures ouvrables. L’Éditeur s’efforce de traiter en priorité les incidents empêchant les réservations ou l’encaissement.',
  ] },
  { id: 'responsabilite', title: 'Responsabilité', body: [
    'Le Service est fourni « en l’état ». L’Éditeur ne garantit pas qu’il sera exempt de toute erreur ni qu’il répondra à tous les besoins particuliers du Salon.',
    'L’Éditeur n’est pas responsable : des dommages indirects (perte de chiffre d’affaires, de clientèle, de bénéfice, d’image, rendez-vous manqués) ; des données inexactes saisies par les Utilisateurs ; de l’utilisation faite du Service par le Salon, son équipe ou ses clients ; des relations entre le Salon et ses Clients finaux.',
    'Dans tous les cas, et sauf faute lourde ou intentionnelle, la responsabilité totale de l’Éditeur, toutes causes confondues, est limitée au montant effectivement payé par le Salon au titre du Service au cours des 12 mois précédant le fait générateur. Pour un Service utilisé gratuitement, aucune indemnité ne pourra être réclamée au-delà de ce que la loi impose.',
    note(<>Ces limitations sont un élément déterminant de l’équilibre économique du Service et du prix proposé.</>),
  ] },
  { id: 'garantie', title: 'Garantie du Salon', body: [
    'Le Salon garantit l’Éditeur contre toute réclamation, action ou condamnation d’un tiers (notamment d’un Client final ou d’un membre de son équipe) résultant de sa propre utilisation du Service, des données ou contenus qu’il y saisit ou d’un manquement aux Conditions.',
  ] },
  { id: 'duree', title: 'Durée, suspension et résiliation', body: [
    'Les Conditions s’appliquent pendant toute la durée d’utilisation du Service. Le Salon peut résilier à tout moment en nous contactant ; la résiliation prend effet à la fin de la période déjà payée.',
    'L’Éditeur peut suspendre ou résilier un compte, sans préavis en cas de manquement grave (usages interdits, fraude, atteinte à la sécurité), ou avec un préavis de 30 jours dans les autres cas.',
  ] },
  { id: 'reversibilite', title: 'Récupération des données (réversibilité)', body: [
    'Avant la fermeture de son compte, et pendant 30 jours après celle-ci, le Salon peut demander l’export de ses données (clients, rendez-vous, encaissements) dans un format courant. Passé ce délai, les données sont supprimées conformément à la Politique de confidentialité, sauf obligation légale de conservation.',
  ] },
  { id: 'confidentialite', title: 'Confidentialité', body: [
    'Chaque partie garde confidentielles les informations non publiques de l’autre partie dont elle a connaissance à l’occasion du Service, pendant la durée d’utilisation et 3 ans après. Le traitement des données personnelles est décrit dans la Politique de confidentialité.',
  ] },
  { id: 'force-majeure', title: 'Force majeure', body: [
    'Aucune partie n’est responsable d’un manquement causé par un événement de force majeure au sens de la loi tunisienne et de la jurisprudence (catastrophe, panne générale des réseaux ou de l’électricité, décision des autorités, cyberattaque d’ampleur exceptionnelle…).',
  ] },
  { id: 'divers', title: 'Dispositions diverses', body: [
    ul([
      'L’Éditeur peut céder les Conditions à toute société qui reprendrait le Service ; le Salon en est informé.',
      'Si une clause est déclarée nulle, les autres clauses restent applicables.',
      'Le fait de ne pas se prévaloir d’un manquement ne vaut pas renonciation à s’en prévaloir plus tard.',
      'Les enregistrements informatiques du Service font foi entre les parties, sauf preuve contraire.',
    ]),
  ] },
  { id: 'modifications', title: 'Modification des Conditions', body: [
    'L’Éditeur peut modifier les Conditions. La version applicable est celle publiée sur cette page. Les Salons sont informés de toute modification importante au moins 30 jours avant son entrée en vigueur ; la poursuite de l’utilisation du Service après cette date vaut acceptation.',
  ] },
  { id: 'droit', title: 'Droit applicable et litiges', body: [
    'Les Conditions sont régies par le droit tunisien. En cas de différend, les parties recherchent d’abord une solution amiable. À défaut d’accord dans un délai de 30 jours, le litige sera soumis à la compétence exclusive des tribunaux de Tunis.',
  ] },
  { id: 'contact', title: 'Contact', body: [
    <><ContactLine /> Voir aussi la <Link href="/privacy" className="underline">Politique de confidentialité</Link> et l’<Link href="/dpa" className="underline">Accord de traitement des données</Link>.</>,
  ] },
]

export default function TermsPage() {
  return (
    <LegalPage doc="terms" title="Conditions générales d’utilisation" summary={SUMMARY} sections={SECTIONS}
      lead={`Les règles qui encadrent l’utilisation de ${BRAND} by ${MAKER} par les salons, leurs équipes et leurs clients.`} />
  )
}
