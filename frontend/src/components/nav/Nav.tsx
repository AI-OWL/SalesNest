'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import styles from './Nav.module.css'

export function Nav() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>('.cosmos-viewport-scroller')
    const onScroll = () => {
      const y = scroller ? scroller.scrollTop : window.scrollY
      setScrolled(y > 40)
    }
    const target: HTMLElement | Window = scroller ?? window
    target.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => target.removeEventListener('scroll', onScroll)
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
