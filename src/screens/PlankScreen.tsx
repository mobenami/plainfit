import { useState } from 'react'
import { Navigate } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { ExerciseDemo } from '../components/ExerciseDemo'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { Timer } from '../components/Timer'
import { exerciseBySlug } from '../data/catalog'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { earlierSteps, previousStepPath } from './placement/steps'
import { RESULTS_SAVE_ERROR, type PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const STEP = 'plank'

/** Plank is always the last test, so it always submits. */
export function PlankScreen({
  basePath = '/onboarding',
  submitLabel = 'See my program',
  saveErrorMessage = RESULTS_SAVE_ERROR,
}: PlacementStepProps) {
  const { draft, types, tests, firstBackTo } = useOnboardingDraft()
  const stopwatch = useStopwatch()
  const [seconds, setSeconds] = useState(0)
  const submit = usePlacementSubmit()
  useWakeLock(stopwatch.status === 'running')
  const cue = exerciseBySlug('plank').cues

  // Exercise types spec AC6: this visit runs the plank test, and earlier answers are in.
  const missingEarlier = earlierSteps(tests, STEP).some(
    (s) => (s === 'push-ups' && draft.pushUps === undefined) || (s === 'squats' && draft.squats === undefined),
  )
  if (!tests.includes(STEP) || missingEarlier) return <Navigate to={basePath} replace />

  const stop = () => setSeconds(stopwatch.stop())
  const restart = () => {
    submit.dismiss()
    stopwatch.restart()
  }

  let actions
  if (stopwatch.status === 'running') {
    actions = <Button onClick={stop}>Stop</Button>
  } else if (stopwatch.status === 'stopped') {
    actions = (
      <>
        <Button variant="secondary" onClick={restart} busy={submit.saving}>
          Restart
        </Button>
        <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving}>
          {submit.failed ? 'Try again' : submitLabel}
        </Button>
      </>
    )
  } else {
    actions = <Button onClick={stopwatch.start}>Start</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title="Plank hold" backTo={previousStepPath(basePath, tests, STEP, firstBackTo)} />
      <p className={styles.text}>
        Hold a forearm plank as long as you can with good form. Tap Stop when your hips drop or you
        need to rest.
      </p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="plank" />
      {stopwatch.status !== 'idle' && <Timer label="Time held" seconds={stopwatch.elapsedSec} />}
      {stopwatch.status === 'stopped' && (
        <PlacementForm
          types={types}
          tests={tests}
          values={{ pushUps: draft.pushUps, squats: draft.squats, plankSec: seconds }}
          onSubmit={submit.onSubmit}
        >
          <Stepper label="Seconds held" value={seconds} onChange={setSeconds} />
        </PlacementForm>
      )}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={saveErrorMessage} />
    </Screen>
  )
}
