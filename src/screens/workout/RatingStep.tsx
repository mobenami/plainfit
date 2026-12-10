import { useState } from 'react'
import { Button } from '../../components/Button'
import { RatingGroup } from '../../components/RatingGroup'
import { Screen } from '../../components/Screen'
import type { Rating } from '../../domain/workout'
import { useT } from '../../hooks/useLanguage'
import styles from './Workout.module.css'

interface RatingStepProps {
  exerciseName: string
  /** The last exercise: the button reads "Finish workout". */
  last: boolean
  busy: boolean
  saveFailed: boolean
  onSubmit: (rating: Rating) => void
}

/** "How did <exercise> feel?" after an exercise's last set (spec AC13). */
export function RatingStep({ exerciseName, last, busy, saveFailed, onSubmit }: RatingStepProps) {
  const [rating, setRating] = useState<Rating>('good')
  const t = useT()
  const question = t.workout.howDidItFeel(exerciseName)
  return (
    <Screen
      actions={
        <Button busy={busy} onClick={() => onSubmit(rating)}>
          {last ? t.workout.finishWorkout : t.workout.nextExercise}
        </Button>
      }
    >
      <h1 className={styles.heading}>{question}</h1>
      <RatingGroup label={question} value={rating} onChange={setRating} />
      {saveFailed && (
        <p role="alert" className={styles.alert}>
          {t.workout.saveFailed}
        </p>
      )}
    </Screen>
  )
}
