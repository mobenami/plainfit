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
import { useCatalog, useT } from '../hooks/useLanguage'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { earlierSteps, nextStepPath, previousStepPath } from './placement/steps'
import type { PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const STEP = 'plank'

/** The last placement test: it submits, unless an exercise test follows (choose individual exercises spec AC7). */
export function PlankScreen({
  basePath = '/onboarding',
  submitLabel = 'seeMyProgram',
  saveError = 'results',
}: PlacementStepProps) {
  const t = useT()
  const shown = useCatalog()
  const { draft, setDraft, types, equipment, tests, picks, exerciseTests, steps, firstBackTo } = useOnboardingDraft()
  const navigate = useNavigate()
  const stopwatch = useStopwatch()
  const [seconds, setSeconds] = useState(draft.plankSec ?? 0)
  const submit = usePlacementSubmit()
  useWakeLock(stopwatch.status === 'running')
  const cue = exerciseBySlug('plank', shown).cues

  // Exercise types spec AC6: this visit runs the plank test, and earlier answers are in.
  const missingEarlier = earlierSteps(steps, STEP).some(
    (s) => (s === 'push-ups' && draft.pushUps === undefined) || (s === 'squats' && draft.squats === undefined),
  )
  if (!tests.includes(STEP) || missingEarlier) return <Navigate to={basePath} replace />

  const next = nextStepPath(basePath, steps, STEP)
  // Coming back from a later step: show the time already given.
  const stopped = stopwatch.status === 'stopped' || (stopwatch.status === 'idle' && draft.plankSec !== undefined)
  const stop = () => setSeconds(stopwatch.stop())
  const restart = () => {
    submit.dismiss()
    stopwatch.restart()
  }

  let actions
  if (stopwatch.status === 'running') {
    actions = <Button onClick={stop}>{t.common.stop}</Button>
  } else if (stopped) {
    actions = (
      <>
        <Button variant="secondary" onClick={restart} busy={submit.saving}>
          {t.common.restart}
        </Button>
        {next ? (
          <Button
            onClick={() => {
              setDraft({ plankSec: seconds })
              navigate(next)
            }}
          >
            {t.common.next}
          </Button>
        ) : (
          <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving}>
            {submit.failed ? t.common.tryAgain : t.placement.submit[submitLabel]}
          </Button>
        )}
      </>
    )
  } else {
    actions = <Button onClick={stopwatch.start}>{t.common.start}</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title={t.placement.plankTitle} backTo={previousStepPath(basePath, steps, STEP, firstBackTo)} />
      <p className={styles.text}>{t.placement.plankText}</p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="plank" />
      {stopwatch.status !== 'idle' && <Timer label={t.common.timeHeld} seconds={stopwatch.elapsedSec} />}
      {stopped &&
        (next ? (
          <Stepper label={t.placement.secondsHeld} value={seconds} onChange={setSeconds} />
        ) : (
          <PlacementForm
            types={types}
            equipment={equipment}
            tests={tests}
            picks={picks}
            exerciseTests={exerciseTests}
            values={{ pushUps: draft.pushUps, squats: draft.squats, plankSec: seconds }}
            onSubmit={submit.onSubmit}
          >
            <Stepper label={t.placement.secondsHeld} value={seconds} onChange={setSeconds} />
          </PlacementForm>
        ))}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={t.placement.saveError[saveError]} />
    </Screen>
  )
}
