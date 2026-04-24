'use client'

import styles from './StatsTicker.module.css'

const items = [
  { num: '3×', label: 'Faster onboarding' },
  { num: '94%', label: 'Training completion' },
  { num: '12k+', label: 'Reps trained' },
  { num: '48h', label: 'DNA to first session' },
  { num: '23%', label: 'Avg close rate lift' },
  { num: '500+', label: 'Enterprise teams' },
]

function splitStatNum(raw: string) {
  const m = raw.match(/^([\d.]+)(.*)$/)
  if (!m) return { base: raw, suffix: '' }
  return { base: m[1], suffix: m[2] || '' }
}

export function StatsTicker() {
  const doubled = [...items, ...items]

  return (
    <div className={styles.wrap}>
      <div className={styles.track}>
        {doubled.map((item, i) => {
          const { base, suffix } = splitStatNum(item.num)
          return (
            <div key={`${item.label}-${i}`} className={styles.cell}>
              <span className={styles.num}>
                {base}
                {suffix ? <span className={styles.numAccent}>{suffix}</span> : null}
              </span>
              <span className={styles.label}>{item.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
