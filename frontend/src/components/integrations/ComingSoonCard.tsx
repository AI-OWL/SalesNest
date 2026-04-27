import type { ComingSoonItem } from '@/lib/types/integrations'
import styles from './ComingSoonCard.module.css'

export function ComingSoonCard({ item }: { item: ComingSoonItem }) {
  return (
    <div className={styles.card}>
      <div className={styles.logo} style={{ background: item.bg, color: item.color, borderColor: `${item.color}33` }}>
        {item.initials}
      </div>
      <div className={styles.meta}>
        <div className={styles.row}>
          <span className={styles.name}>{item.name}</span>
          <span className={styles.badge}>Coming soon</span>
        </div>
        <p className={styles.desc}>{item.desc}</p>
      </div>
    </div>
  )
}
