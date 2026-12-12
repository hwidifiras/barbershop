import Link from 'next/link'
import { bricolage, dmSans } from '@/lib/landing-fonts'
import { BRAND, COMPANY, MAKER } from '@/lib/brand'
import styles from './public-layout.module.css'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${styles.page} ${bricolage.variable} ${dmSans.variable}`}>
      <nav className={styles.nav}>
        <Link href="/" className={styles.navBrand}>{BRAND}</Link>
        <div className={styles.navRight}>
          <Link href="/login" className={styles.navLink}>Se connecter</Link>
          <Link href="/register" className={styles.btnNav}>Créer mon salon</Link>
        </div>
      </nav>
      <main className={styles.main}>{children}</main>
      <footer className={styles.footer}>
        <div className={styles.footerBrand}>{BRAND}</div>
        <div className={styles.footerCopy}>© 2026 {BRAND} by {MAKER} · {COMPANY}</div>
        <div className={styles.footerLinks}>
          <Link href="/">Accueil</Link>
          <Link href="/terms">Conditions</Link>
          <Link href="/privacy">Confidentialité</Link>
          <Link href="/cookies">Cookies</Link>
          <Link href="/mentions-legales">Mentions légales</Link>
        </div>
      </footer>
    </div>
  )
}
