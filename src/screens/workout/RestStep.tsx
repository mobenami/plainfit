import { useEffect } from 'react'
import { Button } from '../../components/Button'
import { ExerciseThumbnail } from '../../components/ExerciseThumbnail'
import { Screen } from '../../components/Screen'
import { Switch } from '../../components/Switch'
import { Timer } from '../../components/Timer'
import { useCountdown } from '../../hooks/useCountdown'
import { useT } from '../../hooks/useLanguage'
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
  const t = useT()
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
          <Button variant="secondary" aria-label={t.workout.addSeconds} onClick={() => countdown.addSeconds(15)}>
            {t.workout.plusSeconds}
          </Button>
          <Button onClick={onDone}>{t.workout.skipRest}</Button>
        </>
      }
    >
      <h1 className={styles.heading}>{t.workout.rest}</h1>
      <Timer label={t.common.timeLeft} seconds={countdown.remaining} />
      <p className={`${styles.muted} ${styles.upNext}`}>
        <ExerciseThumbnail slug={props.upNextSlug} />
        {props.upNext}
      </p>
      <Switch label={t.workout.sound} checked={props.soundOn} onChange={props.onSoundChange} />
      {props.soundFailed && (
        <p role="alert" className={styles.alert}>
          {t.workout.saveFailed}
        </p>
      )}
    </Screen>
  )
}
