import type { Metadata } from 'next'
import { BRAND, COMPANY, LEGAL, MAKER, SITE_URL } from '@/lib/brand'
import { ContactLines, LegalPage, ul, type LegalSection } from '@/components/legal/legal-page'

export const metadata: Metadata = {
  title: `Mentions légales — ${BRAND}`,
  description: `Éditeur et hébergeurs du site ${BRAND} by ${MAKER}.`,
  alternates: { canonical: '/mentions-legales' },
}

const SECTIONS: LegalSection[] = [
  { title: 'Éditeur', body: [
    ul([
      <>Site : {SITE_URL.replace('https://', '')}</>,
      <>Produit : {BRAND} by {MAKER}</>,
      <>Société : {COMPANY}{LEGAL.form ? `, ${LEGAL.form}` : ''}, Tunisie</>,
      ...(LEGAL.rne ? [<>Identifiant (RNE / matricule fiscal) : {LEGAL.rne}</>] : []),
      ...(LEGAL.address ? [<>Siège : {LEGAL.address}</>] : []),
    ]),
    <ContactLines key="c" />,
  ] },
  { title: 'Hébergement', body: [
    ul([
      <>Site : Vercel Inc. (<a href="https://vercel.com" className="underline">vercel.com</a>), serveurs en Irlande (Union européenne).</>,
      <>Base de données : Supabase Inc. (<a href="https://supabase.com" className="underline">supabase.com</a>), serveurs en Irlande (Union européenne).</>,
    ]),
  ] },
  { title: 'Propriété intellectuelle', body: [
    `Les marques ${BRAND} et ${MAKER}, les logos, le logiciel, les écrans et les textes du site sont la propriété de ${COMPANY}. Toute reproduction sans autorisation écrite est interdite.`,
  ] },
  { title: 'Données personnelles', body: [
    'Voir la politique de confidentialité et les conditions d’utilisation.',
  ] },
]

export default function LegalNoticePage() {
  return <LegalPage title="Mentions légales" updated="12 décembre 2026" sections={SECTIONS} />
}
