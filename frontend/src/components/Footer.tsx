import Link from 'next/link'
import styles from './Footer.module.css'

const columns = [
  {
    title: 'Platform',
    links: [
      { label: 'Company DNA', href: '/lp/product' },
      { label: 'Hatch Modules', href: '/lp/product' },
      { label: 'Voice role-play', href: '/lp/product' },
      { label: 'Performance reporting', href: '/lp/product' },
      { label: 'CRM context', href: '/lp/product' },
    ],
  },
  {
    title: 'Use Cases',
    links: [
      { label: 'New-hire ramp', href: '/lp/product' },
      { label: 'Hatch roleplay', href: '/lp/product' },
      { label: 'Tactical feedback', href: '/lp/product' },
      { label: 'Manager coaching', href: '/lp/product' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/lp/company' },
      { label: 'Resources', href: '/lp/resources' },
      { label: 'Contact', href: 'mailto:info@salesnest.org' },
    ],
  },
  {
    title: 'Social',
    links: [
      { label: 'LinkedIn', href: 'https://www.linkedin.com' },
      { label: 'YouTube', href: 'https://www.youtube.com' },
    ],
  },
]

export function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.top}>
          <div className={styles.brandBlock}>
            <Link href="/" className={styles.logo}>
              SalesNest
            </Link>
            <p className={styles.brandCopy}>
              Train reps before they touch real leads. Turn Company DNA into modules, voice practice, feedback, and
              manager-ready proof.
            </p>
            <div className={styles.trustBadges} aria-label="Trust signals">
              <span>Hatch practice</span>
              <span>CRM context</span>
              <span>Readiness proof</span>
            </div>
          </div>

          <form className={styles.signup} action="/lp/request-demo">
            <label htmlFor="footer-email">Request a demo</label>
            <div className={styles.signupRow}>
              <input id="footer-email" name="email" type="email" inputMode="email" placeholder="you@company.com" />
              <button type="submit">Book a demo</button>
            </div>
          </form>
        </div>

        <nav className={styles.columns} aria-label="Footer navigation">
          {columns.map((column) => (
            <div key={column.title} className={styles.column}>
              <h2>{column.title}</h2>
              {column.links.map((link) =>
                link.href.startsWith('http') || link.href.startsWith('mailto:') ? (
                  <a key={link.label} href={link.href}>
                    {link.label}
                  </a>
                ) : (
                  <Link key={link.label} href={link.href}>
                    {link.label}
                  </Link>
                ),
              )}
            </div>
          ))}
        </nav>

        <div className={styles.bottom}>
          <p>© 2026 SalesNest. All rights reserved.</p>
          <div>
            <a href="mailto:info@salesnest.org?subject=Terms">Terms of Service</a>
            <span>|</span>
            <a href="mailto:info@salesnest.org?subject=Privacy">Privacy Policy</a>
          </div>
        </div>

        <p className={styles.noticeText}>
          <strong>Training notice.</strong> SalesNest uses artificial intelligence and simulated conversations. Feedback
          and scores may be incomplete, approximate, or inaccurate. The product is for practice and skill development
          only.
        </p>
      </div>
    </footer>
  )
}
