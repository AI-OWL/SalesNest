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
  // Default light so SSR and first client paint match (landing is always light).
  const [isLightShell, setIsLightShell] = useState(true)
  useEffect(() => {
    const marketingLight = document.documentElement.hasAttribute('data-marketing-light')
    setIsLightShell(marketingLight || resolvedTheme !== 'dark')
  }, [resolvedTheme])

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
