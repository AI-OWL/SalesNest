'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { SalesNestLogo } from '@/components/layout/SalesNestLogo'
import styles from './Nav.module.css'

const NAV_LINKS = [
  { href: '/lp/product', label: 'Product' },
  { href: '/lp/company', label: 'Company' },
  { href: '/lp/pricing', label: 'Pricing' },
  { href: '/lp/resources', label: 'Resources' },
] as const

export function Nav() {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <motion.nav
      initial={{ y: -12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className={styles.nav}
      style={{
        background: scrolled ? 'rgba(13,17,23,0.28)' : 'transparent',
        backdropFilter: scrolled ? 'blur(14px) saturate(1.1)' : 'none',
        WebkitBackdropFilter: scrolled ? 'blur(14px) saturate(1.1)' : 'none',
        borderBottom: scrolled ? '1px solid rgba(255,255,255,0.05)' : '1px solid transparent',
      }}
    >
      <Link href="/" className={styles.logo} aria-label="SalesNest home">
        <SalesNestLogo variant="full" priority className="text-lg sm:text-xl" />
      </Link>

      <div className={styles.links}>
        {NAV_LINKS.map((item) => (
          <Link key={item.href} href={item.href} className={styles.navLink}>
            {item.label}
          </Link>
        ))}
      </div>

      <div className={styles.actions}>
        <Link href="/auth/login" className={styles.loginBtn}>
          Log in
        </Link>
        <Link href="/lp/request-demo" className={styles.demoBtn}>
          Book a discovery call
        </Link>
      </div>
    </motion.nav>
  )
}
