import type { Metadata } from 'next'
import Link from 'next/link'
import { BRAND, COMPANY, LEGAL, MAKER, SITE_URL } from '@/lib/brand'
import { ContactLine, LegalPage, table, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Mentions légales — ${BRAND}`,
  description: `Éditeur du site et de la solution ${BRAND} by ${MAKER} : ${COMPANY}, société tunisienne de services informatiques.`,
  alternates: { canonical: '/mentions-legales' },
}

const SECTIONS: LegalSection[] = [
  { id: 'editeur', title: 'Éditeur', body: [
    table([], [
      ['Société', `${COMPANY}${LEGAL.form ? `, ${LEGAL.form}` : ''}`],
      ['Activité', 'Services informatiques, conception, développement et édition de logiciels'],
      ...(LEGAL.rne ? [['Matricule fiscal', LEGAL.rne]] : []),
      ...(LEGAL.address ? [['Siège social', LEGAL.address]] : []),
      ['Pays', 'Tunisie'],
      ['Solution', `${BRAND} by ${MAKER}`],
      ['Site', SITE_URL.replace('https://', '')],
    ]),
    `${COMPANY} a conçu et développé la solution ${BRAND} by ${MAKER}, dont elle détient l’ensemble des droits.`,
  ] },
  { id: 'hebergement', title: 'Hébergement', body: [
    'Le site et les données sont hébergés par des fournisseurs d’infrastructure cloud de premier plan, dans des centres de données situés dans l’Union européenne (Irlande). Leurs coordonnées peuvent être communiquées sur simple demande.',
  ] },
  { id: 'propriete', title: 'Propriété intellectuelle', body: [
    `L’ensemble des éléments du site et de la solution (logiciel, code, structure, design, textes, images, logos, marques ${BRAND}, ${MAKER} et ${COMPANY}) est la propriété exclusive de ${COMPANY}. Toute reproduction, représentation ou exploitation, totale ou partielle, sans autorisation écrite préalable est interdite et constitue une contrefaçon.`,
    'Les noms, logos et photos des salons affichés sur leurs pages de réservation appartiennent à leurs titulaires respectifs.',
  ] },
  { id: 'responsabilite', title: 'Responsabilité', body: [
    'L’éditeur s’efforce d’assurer l’exactitude des informations publiées sur le site, sans pouvoir garantir l’absence d’erreur. Les informations des salons (prestations, prix, horaires) sont publiées sous leur seule responsabilité. Les liens vers des sites tiers n’engagent pas l’éditeur.',
  ] },
  { id: 'donnees', title: 'Données personnelles et cookies', body: [
    <>Voir la <Link href="/privacy" className="underline">Politique de confidentialité</Link>, la <Link href="/cookies" className="underline">Politique cookies</Link> et l’<Link href="/dpa" className="underline">Accord de traitement des données</Link>.</>,
  ] },
  { id: 'droit', title: 'Droit applicable', body: [
    'Le site est soumis au droit tunisien. Tout litige relève de la compétence des tribunaux de Tunis.',
  ] },
  { id: 'contact', title: 'Contact', body: [<ContactLine key="c" />] },
]

export default function LegalNoticePage() {
  return (
    <LegalPage doc="mentions" title="Mentions légales" sections={SECTIONS}
      lead={`Informations sur l’éditeur du site et de la solution ${BRAND} by ${MAKER}.`} />
  )
}
