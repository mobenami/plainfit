import { useT } from '../../hooks/useLanguage'
import styles from '../Onboarding.module.css'

interface PlacementAlertsProps {
  failed: boolean
  blocked: boolean
  saveErrorMessage: string
}

/** The save error, and the retest's "workout in progress" refusal (retest spec AC6). */
export function PlacementAlerts({ failed, blocked, saveErrorMessage }: PlacementAlertsProps) {
  const t = useT()
  return (
    <>
      {failed && (
        <p role="alert" className={styles.alert}>
          {saveErrorMessage}
        </p>
      )}
      {blocked && (
        <p role="alert" className={styles.alert}>
          {t.placement.blocked}
        </p>
      )}
    </>
  )
}
