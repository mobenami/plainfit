import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { Timer } from '../components/Timer'
import { exerciseBySlug } from '../data/catalog'
import { useCountdown } from '../hooks/useCountdown'
import { useWakeLock } from '../hooks/useWakeLock'
import { playTone, unlockAudio, vibrate } from '../platform/feedback'
import styles from './Onboarding.module.css'
import type { PlacementStepProps } from './placement/types'

const DURATION_SEC = 60

export function SquatsScreen({ basePath = '/onboarding' }: PlacementStepProps) {
  const { draft, setDraft } = useOnboardingDraft()
  const navigate = useNavigate()
  const [count, setCount] = useState(draft.squats ?? 0)
  const countdown = useCountdown(DURATION_SEC, () => {
    playTone()
    vibrate()
  })
  useWakeLock(countdown.status === 'running')
  const cue = exerciseBySlug('bodyweight_squat').cues

  if (draft.pushUps === undefined) return <Navigate to={basePath} replace />

  const { status } = countdown
  // Coming back from the plank step: show the count already given.
  const ended =
    status === 'stopped' || status === 'finished' || (status === 'idle' && draft.squats !== undefined)

  const startTimer = () => {
    unlockAudio()
    countdown.start()
  }
  const next = () => {
    setDraft({ squats: count })
    navigate(`${basePath}/plank`)
  }

  let actions
  if (status === 'running') {
    actions = <Button onClick={countdown.stop}>Stop</Button>
  } else if (ended) {
    actions = (
      <>
        <Button variant="secondary" onClick={startTimer}>
          Restart timer
        </Button>
        <Button onClick={next}>Next</Button>
      </>
    )
  } else {
    actions = <Button onClick={startTimer}>Start timer</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title="Squats in 60 seconds" backTo={`${basePath}/push-ups`} />
      <p className={styles.text}>
        Do as many bodyweight squats as you can in 60 seconds. Rest if you need to; the clock keeps
        running.
      </p>
      {cue && <p className={styles.cue}>{cue}</p>}
      {status !== 'idle' && <Timer label="Time left" seconds={countdown.remaining} />}
      {status === 'finished' && <p className={styles.status}>Time&apos;s up</p>}
      {ended && <Stepper label="Squats done" value={count} onChange={setCount} />}
    </Screen>
  )
}
