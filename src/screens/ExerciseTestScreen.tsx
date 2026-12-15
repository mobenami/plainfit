import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { ExerciseDemo } from '../components/ExerciseDemo'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { Timer } from '../components/Timer'
import type { Exercise } from '../data/catalog/types'
import { useCatalog, useT } from '../hooks/useLanguage'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'
import styles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { earlierSteps, exerciseTestStep, nextStepPath, previousStepPath } from './placement/steps'
import type { PlacementStepProps } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

/**
 * A picked exercise's max test (choose individual exercises spec AC8, AC9):
 * most reps in one set, or the longest hold. One step per exercise, keyed by
 * the slug so moving to the next exercise starts fresh.
 */
export function ExerciseTestScreen(props: PlacementStepProps) {
  const { exercise: slug = '' } = useParams()
  return <ExerciseTest key={slug} slug={slug} {...props} />
}

function ExerciseTest({
  slug,
  basePath = '/onboarding',
  submitLabel = 'seeMyProgram',
  saveError = 'results',
}: PlacementStepProps & { slug: string }) {
  const shown = useCatalog()
  const { draft, types, equipment, tests, picks, exerciseTests, steps, firstBackTo } = useOnboardingDraft()
  const exercise = shown.exercises.find((e) => e.slug === slug)
  const step = exerciseTestStep(slug)

  // AC9: only for an exercise this visit tests, with every earlier answer in.
  const answered = (earlier: string) =>
    (earlier === 'push-ups' && draft.pushUps !== undefined) ||
    (earlier === 'squats' && draft.squats !== undefined) ||
    (earlier === 'plank' && draft.plankSec !== undefined) ||
    exerciseTests.some((s) => exerciseTestStep(s) === earlier && draft.exerciseResults?.[s] !== undefined)
  if (!exercise || !exerciseTests.includes(slug) || !earlierSteps(steps, step).every(answered)) {
    return <Navigate to={basePath} replace />
  }

  return (
    <ExerciseTestStep
      exercise={exercise}
      submitLabel={submitLabel}
      saveError={saveError}
      backTo={previousStepPath(basePath, steps, step, firstBackTo)}
      next={nextStepPath(basePath, steps, step)}
      form={{ types, equipment, tests, picks, exerciseTests }}
    />
  )
}

interface ExerciseTestStepProps {
  exercise: Exercise
  submitLabel: NonNullable<PlacementStepProps['submitLabel']>
  saveError: NonNullable<PlacementStepProps['saveError']>
  backTo: string
  next: string | null
  form: Omit<Parameters<typeof PlacementForm>[0], 'values' | 'onSubmit' | 'children'>
}

function ExerciseTestStep({ exercise, submitLabel, saveError, backTo, next, form }: ExerciseTestStepProps) {
  const t = useT()
  const { draft, setDraft } = useOnboardingDraft()
  const navigate = useNavigate()
  const submit = usePlacementSubmit()
  const stopwatch = useStopwatch()
  const saved = draft.exerciseResults?.[exercise.slug]
  const [value, setValue] = useState(saved ?? 0)
  const timed = exercise.measure === 'seconds'
  useWakeLock(stopwatch.status === 'running')

  // A hold shows its stepper once stopped, or when coming back with an answer.
  const ready = !timed || stopwatch.status === 'stopped' || (stopwatch.status === 'idle' && saved !== undefined)
  const results = { ...draft.exerciseResults, [exercise.slug]: value }
  const change = (next: number) => {
    submit.dismiss()
    setValue(next)
  }
  const restart = () => {
    submit.dismiss()
    stopwatch.restart()
  }

  const primary = next ? (
    <Button
      onClick={() => {
        setDraft({ exerciseResults: results })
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

  let actions
  if (timed && stopwatch.status === 'running') {
    actions = <Button onClick={() => setValue(stopwatch.stop())}>{t.common.stop}</Button>
  } else if (timed && !ready) {
    actions = <Button onClick={stopwatch.start}>{t.common.start}</Button>
  } else if (timed) {
    actions = (
      <>
        <Button variant="secondary" onClick={restart} busy={submit.saving}>
          {t.common.restart}
        </Button>
        {primary}
      </>
    )
  } else {
    actions = primary
  }

  const stepperLabel = timed ? t.workout.secondsHeld(exercise.perSide) : t.workout.repsDone(exercise.perSide)
  return (
    <Screen actions={actions}>
      <ScreenHeader title={exercise.name} backTo={backTo} />
      <p className={styles.text}>{timed ? t.exerciseTest.secondsText : t.exerciseTest.repsText}</p>
      {exercise.perSide && <p className={styles.text}>{t.exerciseTest.weakerSide}</p>}
      {exercise.cues && <p className={styles.cue}>{exercise.cues}</p>}
      <ExerciseDemo slug={exercise.slug} />
      {timed && stopwatch.status !== 'idle' && <Timer label={t.common.timeHeld} seconds={stopwatch.elapsedSec} />}
      {ready && <Stepper label={stepperLabel} value={value} onChange={change} />}
      {ready && !next && (
        <PlacementForm
          {...form}
          values={{ pushUps: draft.pushUps, squats: draft.squats, plankSec: draft.plankSec, exerciseResults: results }}
          onSubmit={submit.onSubmit}
        />
      )}
      <PlacementAlerts failed={submit.failed} blocked={submit.blocked} saveErrorMessage={t.placement.saveError[saveError]} />
    </Screen>
  )
}
