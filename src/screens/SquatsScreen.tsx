import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { ExerciseDemo } from '../components/ExerciseDemo'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { Timer } from '../components/Timer'
import { exerciseBySlug } from '../data/catalog'
import { useCountdown } from '../hooks/useCountdown'
import { useWakeLock } from '../hooks/useWakeLock'
import { playTone, unlockAudio, vibrate } from '../platform/feedback'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { earlierSteps, nextStepPath, previousStepPath } from './placement/steps'
import { RESULTS_SAVE_ERROR, type PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const DURATION_SEC = 60
const STEP = 'squats'

export function SquatsScreen({
  basePath = '/onboarding',
  submitLabel = 'See my program',
  saveErrorMessage = RESULTS_SAVE_ERROR,
}: PlacementStepProps) {
  const { draft, setDraft, types, tests, firstBackTo } = useOnboardingDraft()
  const navigate = useNavigate()
  const [count, setCount] = useState(draft.squats ?? 0)
  const submit = usePlacementSubmit()
  const countdown = useCountdown(DURATION_SEC, () => {
    playTone()
    vibrate()
  })
  useWakeLock(countdown.status === 'running')
  const cue = exerciseBySlug('bodyweight_squat').cues

  // Exercise types spec AC6: this visit runs the squat test, and earlier answers are in.
  const missingEarlier = earlierSteps(tests, STEP).some((s) => s === 'push-ups' && draft.pushUps === undefined)
  if (!tests.includes(STEP) || missingEarlier) return <Navigate to={basePath} replace />

  const { status } = countdown
  // Coming back from a later step: show the count already given.
  const ended =
    status === 'stopped' || status === 'finished' || (status === 'idle' && draft.squats !== undefined)
  const next = nextStepPath(basePath, tests, STEP)

  const startTimer = () => {
    submit.dismiss()
    unlockAudio()
    countdown.start()
  }

  let actions
  if (status === 'running') {
    actions = <Button onClick={countdown.stop}>Stop</Button>
  } else if (ended) {
    actions = (
      <>
        <Button variant="secondary" onClick={startTimer} busy={submit.saving}>
          Restart timer
        </Button>
        {next ? (
          <Button
            onClick={() => {
              setDraft({ squats: count })
              navigate(next)
            }}
          >
            Next
          </Button>
        ) : (
          <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving}>
            {submit.failed ? 'Try again' : submitLabel}
          </Button>
        )}
      </>
    )
  } else {
    actions = <Button onClick={startTimer}>Start timer</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title="Squats in 60 seconds" backTo={previousStepPath(basePath, tests, STEP, firstBackTo)} />
      <p className={styles.text}>
        Do as many bodyweight squats as you can in 60 seconds. Rest if you need to; the clock keeps
        running.
      </p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="bodyweight_squat" />
      {status !== 'idle' && <Timer label="Time left" seconds={countdown.remaining} />}
      {status === 'finished' && <p className={styles.status}>Time&apos;s up</p>}
      {ended && (
        <Stepper
          label="Squats done"
          value={count}
          onChange={(value) => {
            // As on push-ups: a new value hides the last failed save.
            submit.dismiss()
            setCount(value)
          }}
        />
      )}
      {ended && !next && (
        <PlacementForm
          types={types}
          tests={tests}
          values={{ pushUps: draft.pushUps, squats: count }}
          onSubmit={submit.onSubmit}
        />
      )}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={saveErrorMessage} />
    </Screen>
  )
}
