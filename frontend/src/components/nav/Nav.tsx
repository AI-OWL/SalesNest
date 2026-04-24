'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import styles from './Nav.module.css'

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
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      className={styles.nav}
      style={{
        background: scrolled ? 'rgba(13,17,23,0.92)' : 'rgba(13,17,23,0.18)',
        backdropFilter: scrolled ? 'blur(20px)' : 'blur(8px)',
        WebkitBackdropFilter: scrolled ? 'blur(20px)' : 'blur(8px)',
        borderBottom: scrolled ? '1px solid rgba(255,255,255,0.07)' : '1px solid transparent',
      }}
    >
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
          <Link href="#pricing">Pricing</Link>
        </li>
      </ul>

      <div className={styles.actions}>
        <Link href="/auth/login" className={styles.loginBtn}>
          Log in
        </Link>
        <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
          <Link href="/auth/login?tab=create" className={styles.ctaBtn}>
            Get SalesNest free
          </Link>
        </motion.div>
      </div>
    </motion.nav>
  )
}
