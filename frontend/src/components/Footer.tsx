import Link from 'next/link'
import styles from './Footer.module.css'

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.row}>
        <Link href="/" className={styles.logo}>
          Sales<span>Nest</span>
        </Link>
        <nav className={styles.nav}>
          <Link href="#features">Product</Link>
          <Link href="#teams">For Teams</Link>
          <a className={styles.footerLink} href="mailto:info@salesnest.org?subject=Privacy">
            Privacy
          </a>
          <a className={styles.footerLink} href="mailto:info@salesnest.org?subject=Terms">
            Terms
          </a>
        </nav>
        <p className={styles.copy}>© 2026 SalesNest</p>
      </div>
      <div className={styles.notice}>
        <p className={styles.noticeText}>
          <strong className={styles.noticeLead}>Training notice.</strong> SalesNest uses artificial intelligence and
          simulated conversations. Feedback and scores may be incomplete, approximate, or inaccurate. Nothing here is
          legal, financial, tax, medical, or other professional advice. The product is for practice and skill development
          only. You are responsible for how you use SalesNest and for following applicable laws, regulations, and your
          organization&apos;s policies.
        </p>
      </div>
    </footer>
  )
}
