'use client'

import { useCallback, useEffect, useState } from 'react'
import { LineChart, X } from 'lucide-react'
import styles from './ValuePropBanner.module.css'

const STORAGE_KEY = 'sn_integrations_value_props_dismissed'

const CHIPS = [
  'Auto-generate objection modules from lost deals',
  'Track rep activity against pipeline health',
  'Score simulations against real buyer language',
]

type ValuePropBannerProps = {
  hasActiveConnection: boolean
  lastSyncSummary: string
}

export function ValuePropBanner({ hasActiveConnection, lastSyncSummary }: ValuePropBannerProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1') {
        setCollapsed(true)
      }
    } catch {
      /* ignore */
    }
  }, [])

  const dismiss = useCallback(() => {
    setCollapsed(true)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      /* ignore */
    }
  }, [])

  if (collapsed && !expanded) {
    return (
      <div className={styles.collapsedRow}>
        <div className={styles.collapsedStatus}>
          <span
            className={`${styles.pulseDot} ${hasActiveConnection ? styles.dotGrn : styles.dotAmb}`}
            aria-hidden
          />
          <span className={styles.collapsedMeta}>
            {hasActiveConnection ? '1 active connection' : 'No CRM connected'}
          </span>
          <span className={styles.collapsedSync}>{lastSyncSummary}</span>
        </div>
        <button type="button" className={styles.reexpand} onClick={() => setExpanded(true)}>
          What does CRM sync do?
        </button>
      </div>
    )
  }

  return (
    <div className={styles.banner}>
      <button type="button" className={styles.dismiss} onClick={dismiss} aria-label="Dismiss banner">
        <X className="h-4 w-4" />
      </button>
      <div className={styles.inner}>
        <div className={styles.iconCircle} aria-hidden>
          <LineChart className={styles.chartIcon} />
        </div>
        <div className={styles.body}>
          <h2 className={styles.title}>Why connect your CRM?</h2>
          <p className={styles.desc}>
            SalesNest uses CRM context to ground Hatch coaching in your real pipeline: lost reasons, deal stages, and how
            reps actually talk to buyers — not generic scripts.
          </p>
          <ul className={styles.chips}>
            {CHIPS.map((c) => (
              <li key={c} className={styles.chip}>
                {c}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.side}>
          <p className={styles.sideEyebrow}>Sync status</p>
          <div className={styles.statusPill}>
            <span
              className={`${styles.pulseDot} ${hasActiveConnection ? styles.dotGrn : styles.dotAmb}`}
              aria-hidden
            />
            {hasActiveConnection ? '1 active connection' : 'No CRM connected'}
          </div>
          <p className={styles.sideSub}>{lastSyncSummary}</p>
        </div>
      </div>
    </div>
  )
}
