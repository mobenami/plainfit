import styles from '../Onboarding.module.css'

interface PlacementAlertsProps {
  failed: boolean
  blocked: boolean
  saveErrorMessage: string
}

/** The save error, and the retest's "workout in progress" refusal (retest spec AC6). */
export function PlacementAlerts({ failed, blocked, saveErrorMessage }: PlacementAlertsProps) {
  return (
    <>
      {failed && (
        <p role="alert" className={styles.alert}>
          {saveErrorMessage}
        </p>
      )}
      {blocked && (
        <p role="alert" className={styles.alert}>
          Finish or end your workout first. Then you can retake the test.
        </p>
      )}
    </>
  )
}
