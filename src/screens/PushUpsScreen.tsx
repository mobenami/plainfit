import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { ExerciseDemo } from '../components/ExerciseDemo'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { exerciseBySlug } from '../data/catalog'
import { useCatalog, useT } from '../hooks/useLanguage'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { nextStepPath, previousStepPath } from './placement/steps'
import type { PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const STEP = 'push-ups'

export function PushUpsScreen({
  basePath = '/onboarding',
  submitLabel = 'seeMyProgram',
  saveError = 'results',
}: PlacementStepProps) {
  const t = useT()
  const shown = useCatalog()
  const { draft, setDraft, types, equipment, tests, picks, exerciseTests, steps, firstBackTo } = useOnboardingDraft()
  const [count, setCount] = useState(draft.pushUps ?? 0)
  const navigate = useNavigate()
  const submit = usePlacementSubmit()
  const cue = exerciseBySlug('push_up', shown).cues

  // Exercise types spec AC6: only when this visit runs the push-up test.
  if (!tests.includes(STEP)) return <Navigate to={basePath} replace />

  const next = nextStepPath(basePath, steps, STEP)
  const actions = next ? (
    <Button
      onClick={() => {
        setDraft({ pushUps: count })
        navigate(next)
      }}
    >
      {t.common.next}
    </Button>
  ) : (
    <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving}>
      {submit.failed ? t.common.tryAgain : t.placement.submit[submitLabel]}
    </Button>
  )

  return (
    <Screen actions={actions}>
      <ScreenHeader title={t.placement.pushUpsTitle} backTo={previousStepPath(basePath, steps, STEP, firstBackTo)} />
      <p className={styles.text}>{t.placement.pushUpsText}</p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <ExerciseDemo slug="push_up" />
      <Stepper
        label={t.placement.pushUpsDone}
        value={count}
        onChange={(value) => {
          submit.dismiss()
          setCount(value)
        }}
      />
      {!next && (
        <PlacementForm
          types={types}
          equipment={equipment}
          tests={tests}
          picks={picks}
          exerciseTests={exerciseTests}
          values={{ pushUps: count }}
          onSubmit={submit.onSubmit}
        />
      )}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={t.placement.saveError[saveError]} />
    </Screen>
  )
}
