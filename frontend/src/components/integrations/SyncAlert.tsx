import { AlertTriangle } from 'lucide-react'
import styles from './SyncAlert.module.css'

type SyncAlertProps = {
  message: string
}

export function SyncAlert({ message }: SyncAlertProps) {
  return (
    <div className={styles.root} role="status">
      <AlertTriangle className={styles.icon} aria-hidden />
      <p className={styles.text}>{message}</p>
    </div>
  )
}
