import { useState } from 'react'
import { Form, Navigate, useActionData, useNavigation } from 'react-router'
import type { PlankActionData } from '../app/loaders'
import { PLACEMENT_FIELDS } from '../app/parsePlacementForm'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { Timer } from '../components/Timer'
import { exerciseBySlug } from '../data/catalog'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'
import styles from './Onboarding.module.css'
import type { PlacementStepProps } from './placement/types'

const FORM_ID = 'placement-form'

interface PlankScreenProps extends PlacementStepProps {
  /** "See my program" (onboarding) or "See my results" (retest). */
  submitLabel?: string
}

export function PlankScreen({ basePath = '/onboarding', submitLabel = 'See my program' }: PlankScreenProps) {
  const { draft } = useOnboardingDraft()
  const stopwatch = useStopwatch()
  const [seconds, setSeconds] = useState(0)
  // A new measurement hides the error from the previous, failed submission.
  const [errorDismissed, setErrorDismissed] = useState(false)
  const actionData = useActionData<PlankActionData>()
  const navigation = useNavigation()
  useWakeLock(stopwatch.status === 'running')
  const cue = exerciseBySlug('plank').cues

  if (draft.pushUps === undefined || draft.squats === undefined) {
    return <Navigate to={basePath} replace />
  }

  const saving = navigation.state !== 'idle' && navigation.formAction !== undefined
  const failed = actionData?.error === 'save-failed' && !saving && !errorDismissed
  const blocked = actionData?.error === 'blocked' && !saving && !errorDismissed

  const stop = () => setSeconds(stopwatch.stop())
  const restart = () => {
    setErrorDismissed(true)
    stopwatch.restart()
  }

  let actions
  if (stopwatch.status === 'running') {
    actions = <Button onClick={stop}>Stop</Button>
  } else if (stopwatch.status === 'stopped') {
    actions = (
      <>
        <Button variant="secondary" onClick={restart} busy={saving}>
          Restart
        </Button>
        <Button type="submit" form={FORM_ID} busy={saving}>
          {failed ? 'Try again' : submitLabel}
        </Button>
      </>
    )
  } else {
    actions = <Button onClick={stopwatch.start}>Start</Button>
  }

  return (
    <Screen actions={actions}>
      <ScreenHeader title="Plank hold" backTo={`${basePath}/squats`} />
      <p className={styles.text}>
        Hold a forearm plank as long as you can with good form. Tap Stop when your hips drop or you
        need to rest.
      </p>
      {cue && <p className={styles.cue}>{cue}</p>}
      {stopwatch.status !== 'idle' && <Timer label="Time held" seconds={stopwatch.elapsedSec} />}
      {stopwatch.status === 'stopped' && (
        <Form
          method="post"
          id={FORM_ID}
          className={styles.form}
          onSubmit={() => setErrorDismissed(false)}
        >
          <input type="hidden" name={PLACEMENT_FIELDS.pushUpsMax} value={draft.pushUps} />
          <input type="hidden" name={PLACEMENT_FIELDS.squats60s} value={draft.squats} />
          <input type="hidden" name={PLACEMENT_FIELDS.plankSec} value={seconds} />
          <Stepper label="Seconds held" value={seconds} onChange={setSeconds} />
        </Form>
      )}
      {failed && (
        <p role="alert" className={styles.alert}>
          Couldn&apos;t save your results on this device. Try again.
        </p>
      )}
      {blocked && (
        <p role="alert" className={styles.alert}>
          Finish or end your workout first. Then you can retake the test.
        </p>
      )}
    </Screen>
  )
}
