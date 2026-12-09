import { useEffect } from 'react'
import { Button } from '../../components/Button'
import { ExerciseThumbnail } from '../../components/ExerciseThumbnail'
import { Screen } from '../../components/Screen'
import { Switch } from '../../components/Switch'
import { Timer } from '../../components/Timer'
import { useCountdown } from '../../hooks/useCountdown'
import styles from './Workout.module.css'

interface RestStepProps {
  restSec: number
  /** "Up next: <exercise name>, set <n> of <m>" */
  upNext: string
  /** The up-next exercise, for its thumbnail (exercise illustrations AC6). */
  upNextSlug: string
  soundOn: boolean
  soundFailed: boolean
  onSoundChange: (on: boolean) => void
  /** Rest reached 0: tone (if sound is on) and vibration. */
  onCue: () => void
  onDone: () => void
}

/** The rest countdown between sets (spec AC15, AC16, AC20). */
export function RestStep(props: RestStepProps) {
  const { onDone, onCue } = props
  const countdown = useCountdown(props.restSec, () => {
    onCue()
    onDone()
  })
  const { start } = countdown

  useEffect(() => {
    start()
  }, [start])

  return (
    <Screen
      actions={
        <>
          <Button variant="secondary" aria-label="Add 15 seconds" onClick={() => countdown.addSeconds(15)}>
            +15 s
          </Button>
          <Button onClick={onDone}>Skip rest</Button>
        </>
      }
    >
      <h1 className={styles.heading}>Rest</h1>
      <Timer label="Time left" seconds={countdown.remaining} />
      <p className={`${styles.muted} ${styles.upNext}`}>
        <ExerciseThumbnail slug={props.upNextSlug} />
        {props.upNext}
      </p>
      <Switch label="Sound" checked={props.soundOn} onChange={props.onSoundChange} />
      {props.soundFailed && (
        <p role="alert" className={styles.alert}>
          Couldn&apos;t save your workout on this device. Try again.
        </p>
      )}
    </Screen>
  )
}
