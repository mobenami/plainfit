import { Link } from 'react-router'
import { useLanguage, useT } from '../hooks/useLanguage'
import styles from './ScreenHeader.module.css'

interface ScreenHeaderProps {
  title: string
  /** Where "Back" goes. Omit for screens without back navigation. */
  backTo?: string
}

/** The "Back" control at the start of the line (top-left, or top-right in Hebrew) and the screen's single h1. */
export function ScreenHeader({ title, backTo }: ScreenHeaderProps) {
  const t = useT()
  // The arrow points back, against the reading direction (Hebrew language support spec AC18).
  const arrow = useLanguage() === 'he' ? '→' : '←'
  return (
    <header className={styles.header}>
      {backTo && (
        <Link to={backTo} className={styles.back}>
          <span aria-hidden="true">{arrow}</span> {t.common.back}
        </Link>
      )}
      <h1 className={styles.title}>{title}</h1>
    </header>
  )
}
