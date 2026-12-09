import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { ExerciseDemo } from '../components/ExerciseDemo'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { exerciseBySlug } from '../data/catalog'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { nextStepPath, previousStepPath } from './placement/steps'
import { RESULTS_SAVE_ERROR, type PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const STEP = 'push-ups'

export function PushUpsScreen({
  basePath = '/onboarding',
  submitLabel = 'See my program',
  saveErrorMessage = RESULTS_SAVE_ERROR,
}: PlacementStepProps) {
  const { draft, setDraft, types, tests, firstBackTo } = useOnboardingDraft()
  const [count, setCount] = useState(draft.pushUps ?? 0)
  const navigate = useNavigate()
  const submit = usePlacementSubmit()
  const cue = exerciseBySlug('push_up').cues

  // Exercise types spec AC6: only when this visit runs the push-up test.
  if (!tests.includes(STEP)) return <Navigate to={basePath} replace />

  const next = nextStepPath(basePath, tests, STEP)
  const actions = next ? (
    <Button
      onClick={() => {
        setDraft({ pushUps: count })
        navigate(next)
      }}
    >
      Next
    </Button>
  ) : (
    <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving}>
      {submit.failed ? 'Try again' : submitLabel}
    </Button>
  )

  return (
    <Screen actions={actions}>
      <ScreenHeader title="Push-ups" backTo={previousStepPath(basePath, tests, STEP, firstBackTo)} />
      <p className={styles.text}>
        Do as many full push-ups as you can in one set. Stop when your form breaks. If you
        can&apos;t do one, leave it at 0.
      </p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="push_up" />
      <Stepper
        label="Push-ups done"
        value={count}
        onChange={(value) => {
          submit.dismiss()
          setCount(value)
        }}
      />
      {!next && <PlacementForm types={types} tests={tests} values={{ pushUps: count }} onSubmit={submit.onSubmit} />}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={saveErrorMessage} />
    </Screen>
  )
}
