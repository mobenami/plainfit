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
import { useCatalog, useT } from '../hooks/useLanguage'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { earlierSteps, previousStepPath } from './placement/steps'
import type { PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const STEP = 'plank'

/** Plank is always the last test, so it always submits. */
export function PlankScreen({
  basePath = '/onboarding',
  submitLabel = 'seeMyProgram',
  saveError = 'results',
}: PlacementStepProps) {
  const t = useT()
  const shown = useCatalog()
  const { draft, types, equipment, tests, firstBackTo } = useOnboardingDraft()
  const stopwatch = useStopwatch()
  const [seconds, setSeconds] = useState(0)
  const submit = usePlacementSubmit()
  useWakeLock(stopwatch.status === 'running')
  const cue = exerciseBySlug('plank', shown).cues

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
    actions = <Button onClick={stop}>{t.common.stop}</Button>
  } else if (stopwatch.status === 'stopped') {
    actions = (
      <>
        <Button variant="secondary" onClick={restart} busy={submit.saving}>
          {t.common.restart}
        </Button>
        <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving}>
          {submit.failed ? t.common.tryAgain : t.placement.submit[submitLabel]}
        </Button>
      </>
    )
  } else {
    actions = <Button onClick={stopwatch.start}>{t.common.start}</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title={t.placement.plankTitle} backTo={previousStepPath(basePath, tests, STEP, firstBackTo)} />
      <p className={styles.text}>{t.placement.plankText}</p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="plank" />
      {stopwatch.status !== 'idle' && <Timer label={t.common.timeHeld} seconds={stopwatch.elapsedSec} />}
      {stopwatch.status === 'stopped' && (
        <PlacementForm
          types={types}
          equipment={equipment}
          tests={tests}
          values={{ pushUps: draft.pushUps, squats: draft.squats, plankSec: seconds }}
          onSubmit={submit.onSubmit}
        >
          <Stepper label={t.placement.secondsHeld} value={seconds} onChange={setSeconds} />
        </PlacementForm>
      )}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={t.placement.saveError[saveError]} />
    </Screen>
  )
}
