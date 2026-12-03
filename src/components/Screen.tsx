import type { ReactNode } from 'react'
import styles from './Screen.module.css'

interface ScreenProps {
  children: ReactNode
  /** Primary and secondary actions, pinned to the bottom (thumb zone). */
  actions?: ReactNode
}

/** Page frame: single centered column, actions at the bottom. */
export function Screen({ children, actions }: ScreenProps) {
  return (
    <main className={styles.screen}>
      <div className={styles.content}>{children}</div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </main>
  )
}
