import { Link } from 'react-router'
import styles from './ScreenHeader.module.css'

interface ScreenHeaderProps {
  title: string
  /** Where "Back" goes. Omit for screens without back navigation. */
  backTo?: string
}

/** Top-left "Back" control and the screen's single h1. */
export function ScreenHeader({ title, backTo }: ScreenHeaderProps) {
  return (
    <header className={styles.header}>
      {backTo && (
        <Link to={backTo} className={styles.back}>
          <span aria-hidden="true">←</span> Back
        </Link>
      )}
      <h1 className={styles.title}>{title}</h1>
    </header>
  )
}
