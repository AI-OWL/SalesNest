'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import styles from './Nav.module.css'

export function Nav() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav className={`${styles.nav} ${scrolled ? styles.scrolled : ''}`}>
      <Link href="/" className={styles.logo}>
        Sales<span>Nest</span>
      </Link>

      <ul className={styles.links}>
        <li>
          <Link href="#features">Product</Link>
        </li>
        <li>
          <Link href="#teams">For Teams</Link>
        </li>
        <li>
          <Link href="#journey">How it works</Link>
        </li>
        <li>
          <Link href="#cta">Pricing</Link>
        </li>
      </ul>

      <div className={styles.actions}>
        <Link href="/auth/login" className={styles.loginBtn}>
          Log in
        </Link>
        <Link href="/auth/login?tab=create" className={styles.ctaBtn}>
          Get SalesNest free
        </Link>
      </div>
    </nav>
  )
}
