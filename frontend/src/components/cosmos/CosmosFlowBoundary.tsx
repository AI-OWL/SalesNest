'use client'

import type { ReactNode } from 'react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'
import styles from './CosmosFlowBoundary.module.css'

type CosmosFlowBoundaryProps = {
  index: number
  total?: number
  label: string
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
  index,
  total = 7,
  label,
  children,
  gridAccent = false,
  snap = false,
  chromeWeight = 'full',
  className,
}: CosmosFlowBoundaryProps) {
  const idx = String(index).padStart(2, '0')
  const tot = String(total).padStart(2, '0')

  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isLightShell = mounted && resolvedTheme === 'light'

  return (
    <div
      className={`${styles.wrap} ${gridAccent ? styles.gridAccent : ''} ${gridAccent && isLightShell ? styles.gridAccentLight : ''} ${snap ? 'cosmos-snap-section' : ''} ${chromeWeight === 'soft' ? styles.chromeSoft : ''} ${isLightShell ? styles.chromeLight : ''} ${className ?? ''}`}
    >
      {children}
      <div className={styles.overlay} aria-hidden>
        <span className={styles.counter}>
          {idx} / {tot}
        </span>
        <span className={styles.flowLabel}>{label}</span>
        <span className={`${styles.corner} ${styles.cornerTl}`} />
        <span className={`${styles.corner} ${styles.cornerTr}`} />
        <span className={`${styles.corner} ${styles.cornerBl}`} />
        <span className={`${styles.corner} ${styles.cornerBr}`} />
      </div>
    </div>
  )
}
