'use client'

import { cn } from '@/lib/utils'
import styles from './PainPoints.module.css'

export type PainPointIllustrationId = 'training' | 'visibility' | 'coaching' | 'revenue'

function WindowChrome({ title }: { title: string }) {
  return (
    <div className={styles.chrome}>
      <span className={styles.dots} aria-hidden>
        <i />
        <i />
        <i />
      </span>
      <span className={styles.chromeTitle}>{title}</span>
    </div>
  )
}

export function PainPointIllustration({ id }: { id: PainPointIllustrationId }) {
  if (id === 'training') {
    const cards = [
      { rot: -11, x: -92, y: 6, name: 'Alex', initials: 'A', tag: 'Always discount', delay: '0s' },
      { rot: 1, x: 0, y: 14, name: 'The standard', initials: '★', tag: 'Discovery first', front: true, delay: '0.15s' },
      { rot: 12, x: 92, y: 2, name: 'Jordan', initials: 'J', tag: 'Jump to demo', delay: '0.3s' },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.glow} />
        <div className={styles.scripts}>
          {cards.map((card) => (
            <div
              key={card.name}
              className={styles.scriptWrap}
              style={{
                transform: `translate(calc(-50% + ${card.x}px), calc(-50% + ${card.y}px)) rotate(${card.rot}deg)`,
              }}
            >
              <div
                className={cn(styles.script, card.front && styles.scriptFront)}
                style={{ animationDelay: card.delay }}
              >
                <div className={styles.scriptHead}>
                  <span className={cn(styles.avatar, card.front && styles.avatarFront)}>{card.initials}</span>
                  <p className={styles.scriptName}>{card.name}</p>
                </div>
                <p className={styles.scriptTag}>{card.tag}</p>
                <div className={styles.scriptLine} style={{ width: '82%' }} />
                <div className={styles.scriptLine} style={{ width: '58%' }} />
                <div className={styles.scriptLine} style={{ width: '36%' }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (id === 'visibility') {
    const bars = [
      { h: 52, label: 'Disc.', fog: false },
      { h: 78, label: 'Qual.', fog: false },
      { h: 40, label: 'Obj.', fog: true },
      { h: 64, label: 'Close', fog: true },
      { h: 28, label: 'Next', fog: true },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.glow} />
        <div className={styles.forecastCard}>
          <WindowChrome title="Team skill view" />
          <div className={styles.forecastHead}>
            <p className={styles.forecastTitle}>Readiness by motion</p>
            <span className={styles.chip}>Blind spots</span>
          </div>
          <div className={styles.forecast}>
            {bars.map((bar, i) => (
              <div key={bar.label} className={styles.barWrap}>
                <div
                  className={cn(styles.bar, bar.fog && styles.barFog)}
                  style={{ height: `${bar.h}%`, animationDelay: `${i * 80}ms` }}
                />
                <span className={styles.barLabel}>{bar.label}</span>
              </div>
            ))}
            <div className={styles.fogOverlay}>
              <span>Unobserved</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (id === 'coaching') {
    const nodes = [
      { x: -108, y: -42, on: true, label: 'A1' },
      { x: 108, y: -28, on: true, label: 'A2' },
      { x: -96, y: 58, on: false, label: 'B1' },
      { x: 8, y: 82, on: false, label: 'B2' },
      { x: 102, y: 52, on: false, label: 'B3' },
      { x: -8, y: -86, on: false, label: 'C1' },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.glow} />
        <div className={styles.orbit}>
          <span className={styles.ring} />
          <span className={styles.ringInner} />
          {nodes.map((node) => {
            const len = Math.hypot(node.x, node.y)
            const deg = (Math.atan2(node.y, node.x) * 180) / Math.PI
            return (
              <span
                key={`spoke-${node.label}`}
                className={cn(styles.spoke, !node.on && styles.spokeOff)}
                style={{ width: len, transform: `rotate(${deg}deg)` }}
              />
            )
          })}
          <div className={styles.hub}>
            <span>You</span>
          </div>
          {nodes.map((node) => (
            <span
              key={node.label}
              className={cn(styles.node, node.on ? styles.nodeOn : styles.nodeOff)}
              style={{ transform: `translate(${node.x}px, ${node.y}px)` }}
            >
              {node.label}
            </span>
          ))}
          <p className={styles.orbitCaption}>2 of 6 coached this week</p>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.stage} aria-hidden>
      <div className={styles.glowWarn} />
      <div className={styles.deal}>
        <WindowChrome title="Live call" />
        <div className={styles.dealTop}>
          <p className={styles.live}>
            <span className={styles.liveDot} />
            Live opportunity
          </p>
          <p className={styles.dealValue}>$48k</p>
        </div>
        <p className={styles.dealTitle}>Skills still forming on the call</p>
        <p className={styles.dealMeta}>Discovery · first real objection</p>
        <div className={styles.wave} aria-hidden>
          {Array.from({ length: 18 }, (_, i) => (
            <span key={i} style={{ animationDelay: `${i * 70}ms`, height: `${28 + ((i * 17) % 42)}%` }} />
          ))}
        </div>
        <div>
          <div className={styles.meterLabel}>
            <span>Readiness</span>
            <span>At risk</span>
          </div>
          <div className={styles.meter}>
            <div className={styles.meterFill} />
          </div>
        </div>
      </div>
    </div>
  )
}
