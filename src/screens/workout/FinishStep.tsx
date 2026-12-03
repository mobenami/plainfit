import { Button } from '../../components/Button'
import { Screen } from '../../components/Screen'
import styles from './Workout.module.css'

interface FinishStepProps {
  /** "Workout A: Push, legs and hips" */
  workoutLabel: string
  busy: boolean
  saveFailed: boolean
  onFinish: () => void
}

/**
 * Everything is logged but the workout hasn't ended: ending failed after the
 * last rating or skip was saved (or the app closed in between). "Finish
 * workout" retries the end (spec AC21a).
 */
export function FinishStep({ workoutLabel, busy, saveFailed, onFinish }: FinishStepProps) {
  return (
    <Screen
      actions={
        <Button busy={busy} onClick={onFinish}>
          Finish workout
        </Button>
      }
    >
      <h1 className={styles.heading}>{workoutLabel}</h1>
      {saveFailed && (
        <p role="alert" className={styles.alert}>
          Couldn&apos;t save your workout on this device. Try again.
        </p>
      )}
    </Screen>
  )
}
