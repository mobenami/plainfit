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
import { useCountdown } from '../hooks/useCountdown'
import { useWakeLock } from '../hooks/useWakeLock'
import { playTone, unlockAudio, vibrate } from '../platform/feedback'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { earlierSteps, nextStepPath, previousStepPath } from './placement/steps'
import type { PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const DURATION_SEC = 60
const STEP = 'squats'

export function SquatsScreen({
  basePath = '/onboarding',
  submitLabel = 'seeMyProgram',
  saveError = 'results',
}: PlacementStepProps) {
  const t = useT()
  const shown = useCatalog()
  const { draft, setDraft, types, equipment, tests, picks, exerciseTests, steps, firstBackTo } = useOnboardingDraft()
  const navigate = useNavigate()
  const [count, setCount] = useState(draft.squats ?? 0)
  const submit = usePlacementSubmit()
  const countdown = useCountdown(DURATION_SEC, () => {
    playTone()
    vibrate()
  })
  useWakeLock(countdown.status === 'running')
  const cue = exerciseBySlug('bodyweight_squat', shown).cues

  // Exercise types spec AC6: this visit runs the squat test, and earlier answers are in.
  const missingEarlier = earlierSteps(steps, STEP).some((s) => s === 'push-ups' && draft.pushUps === undefined)
  if (!tests.includes(STEP) || missingEarlier) return <Navigate to={basePath} replace />

  const { status } = countdown
  // Coming back from a later step: show the count already given.
  const ended =
    status === 'stopped' || status === 'finished' || (status === 'idle' && draft.squats !== undefined)
  const next = nextStepPath(basePath, steps, STEP)

  const startTimer = () => {
    submit.dismiss()
    unlockAudio()
    countdown.start()
  }

  let actions
  if (status === 'running') {
    actions = <Button onClick={countdown.stop}>{t.common.stop}</Button>
  } else if (ended) {
    actions = (
      <>
        <Button variant="secondary" onClick={startTimer} busy={submit.saving}>
          {t.placement.restartTimer}
        </Button>
        {next ? (
          <Button
            onClick={() => {
              setDraft({ squats: count })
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
    actions = <Button onClick={startTimer}>{t.placement.startTimer}</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title={t.placement.squatsTitle} backTo={previousStepPath(basePath, steps, STEP, firstBackTo)} />
      <p className={styles.text}>{t.placement.squatsText}</p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="bodyweight_squat" />
      {status !== 'idle' && <Timer label={t.common.timeLeft} seconds={countdown.remaining} />}
      {status === 'finished' && <p className={styles.status}>{t.common.timesUp}</p>}
      {ended && (
        <Stepper
          label={t.placement.squatsDone}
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
          equipment={equipment}
          tests={tests}
          picks={picks}
          exerciseTests={exerciseTests}
          values={{ pushUps: draft.pushUps, squats: count }}
          onSubmit={submit.onSubmit}
        />
      )}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={t.placement.saveError[saveError]} />
    </Screen>
  )
}
