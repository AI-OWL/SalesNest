'use client'

import { useMemo, useState } from 'react'
import type { SyncEvent } from '@/lib/types/integrations'
import { HATCH_COMMAND_LIGHT_PANEL_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'
import styles from './ActivityLog.module.css'

type ActivityLogProps = {
  events: SyncEvent[]
  onViewFull?: () => void
  /** Anchor for in-page scroll (e.g. metric CTAs). */
  id?: string
}

function pillClass(severity: SyncEvent['severity'], pill?: string) {
  if (pill === 'Action needed') return styles.pillAmb
  if (pill === 'Success') return styles.pillGrn
  if (pill === 'Error') return styles.pillDan
  if (severity === 'warning') return styles.pillAmb
  if (severity === 'success') return styles.pillGrn
  if (severity === 'error') return styles.pillDan
  return styles.pillInfo
}

function dotClass(severity: SyncEvent['severity']) {
  if (severity === 'success') return styles.dotGrn
  if (severity === 'warning') return styles.dotAmb
  if (severity === 'error') return styles.dotDan
  return styles.dotMuted
}

function formatWhen(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function ActivityLog({ events, onViewFull, id }: ActivityLogProps) {
  const [showAll, setShowAll] = useState(false)
  const visible = useMemo(() => (showAll ? events : events.slice(0, 5)), [events, showAll])

  return (
    <section
      id={id}
      className={cn(HATCH_COMMAND_LIGHT_PANEL_CLASS, '!rounded-2xl !p-6 md:!p-7 !shadow-sm ring-0')}
    >
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Sync activity</p>
          <h2 className={styles.title}>Connection history</h2>
          <p className={styles.sub}>Recent sync events, errors, and data updates.</p>
        </div>
        <button type="button" className={styles.link} onClick={() => (onViewFull ? onViewFull() : setShowAll((v) => !v))}>
          {showAll ? 'Show less' : 'View full log →'}
        </button>
      </header>
      <ul className={styles.list}>
        {visible.map((ev) => (
          <li key={ev.id} className={styles.row}>
            <span className={`${styles.dot} ${dotClass(ev.severity)}`} aria-hidden />
            <div className={styles.main}>
              <div className={styles.titleRow}>
                <span className={styles.evTitle}>{ev.title}</span>
                {ev.pill ? <span className={`${styles.pill} ${pillClass(ev.severity, ev.pill)}`}>{ev.pill}</span> : null}
              </div>
              <p className={styles.evDesc}>{ev.description}</p>
            </div>
            <time className={styles.time} dateTime={ev.occurredAt}>
              {formatWhen(ev.occurredAt)}
            </time>
          </li>
        ))}
      </ul>
    </section>
  )
}
