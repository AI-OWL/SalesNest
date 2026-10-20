'use client'

import type { ReactNode } from 'react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import styles from './CosmosFlowBoundary.module.css'

type CosmosFlowBoundaryProps = {
  children: ReactNode
  /** Subtle line grid + vignette (use sparingly) */
  gridAccent?: boolean
  /** Full-viewport section framing */
  snap?: boolean
  /** Lighter marginalia (less visual noise than full chrome) */
  chromeWeight?: 'full' | 'soft'
  className?: string
}

export function CosmosFlowBoundary({
  children,
  gridAccent = false,
  snap = false,
  chromeWeight = 'full',
  className,
}: CosmosFlowBoundaryProps) {
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  // Marketing routes force light via ThemeProvider + data-marketing-light.
  const marketingLight =
    typeof document !== 'undefined' &&
    document.documentElement.hasAttribute('data-marketing-light')
  const isLightShell = marketingLight || (mounted && resolvedTheme !== 'dark')

  return (
    <div
      className={`${styles.wrap} ${gridAccent ? styles.gridAccent : ''} ${gridAccent && isLightShell ? styles.gridAccentLight : ''} ${snap ? 'cosmos-snap-section' : ''} ${chromeWeight === 'soft' ? styles.chromeSoft : ''} ${isLightShell ? styles.chromeLight : ''} ${className ?? ''}`}
    >
      {children}
      <div className={styles.overlay} aria-hidden>
        <span className={`${styles.corner} ${styles.cornerTl}`} />
        <span className={`${styles.corner} ${styles.cornerTr}`} />
        <span className={`${styles.corner} ${styles.cornerBl}`} />
        <span className={`${styles.corner} ${styles.cornerBr}`} />
      </div>
    </div>
  )
}
