import { useState, type MouseEvent } from 'react'
import { useNavigate, useRouteLoaderData } from 'react-router'
import type { ExercisesData } from '../app/exercisesRoute'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import {
  EXERCISE_TYPES,
  isValidSelection,
  normalizeSelection,
  testsFor,
  testsNeeded,
  type ExerciseType,
} from '../domain/exerciseTypes'
import styles from './ExerciseTypesScreen.module.css'
import onboardingStyles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { EXERCISES_SAVE_ERROR, RESULTS_SAVE_ERROR } from './placement/types'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

const MODES = {
  onboarding: {
    title: 'Choose your exercises',
    line: 'Your workouts include only the types you pick. You can change this later.',
    backTo: '/onboarding',
    basePath: '/onboarding',
    submitLabel: 'See my program',
    saveError: RESULTS_SAVE_ERROR,
  },
  settings: {
    title: 'Your exercises',
    line: 'Your workouts include only the types you pick. Changes apply from your next workout.',
    backTo: '/',
    basePath: '/exercises',
    submitLabel: 'Save',
    saveError: EXERCISES_SAVE_ERROR,
  },
} as const

interface ExerciseTypesScreenProps {
  /** `/onboarding/exercises` (exercise types spec AC1-AC5) or `/exercises` (AC15-AC20). */
  mode: keyof typeof MODES
}

export function ExerciseTypesScreen({ mode }: ExerciseTypesScreenProps) {
  const copy = MODES[mode]
  const { setDraft, types } = useOnboardingDraft()
  const exercises = useRouteLoaderData<ExercisesData>('exercises')
  const [selected, setSelected] = useState<ExerciseType[]>(types)
  const [triedInvalid, setTriedInvalid] = useState(false)
  const submit = usePlacementSubmit()
  const navigate = useNavigate()

  const valid = isValidSelection(selected)
  // Onboarding runs every checked tested type's test; settings only those of
  // types without a level yet (AC17, AC18).
  const tests =
    mode === 'onboarding'
      ? testsFor(selected)
      : testsNeeded(selected, (exercises?.chainsWithLevel ?? []).map((chain) => ({ chain })))

  const toggle = (type: ExerciseType, checked: boolean) => {
    submit.dismiss()
    setSelected((current) =>
      normalizeSelection(checked ? [...current, type] : current.filter((t) => t !== type)),
    )
  }

  const next = () => {
    if (!valid) {
      setTriedInvalid(true)
      return
    }
    setDraft({ types: selected, tests, viaSelection: mode === 'onboarding' })
    navigate(`${copy.basePath}/${tests[0]}`)
  }
  // AC2: an invalid selection doesn't submit; the alert says why.
  const guardSubmit = (event: MouseEvent<HTMLButtonElement>) => {
    if (valid) return
    event.preventDefault()
    setTriedInvalid(true)
  }

  const actions =
    tests.length > 0 ? (
      <Button onClick={next}>Next</Button>
    ) : (
      <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving} onClick={guardSubmit}>
        {submit.failed ? 'Try again' : copy.submitLabel}
      </Button>
    )

  return (
    <Screen actions={actions}>
      <ScreenHeader title={copy.title} backTo={copy.backTo} />
      <p className={onboardingStyles.text}>{copy.line}</p>
      <div className={styles.list}>
        {EXERCISE_TYPES.map((type) => (
          <Checkbox
            key={type.id}
            label={type.label}
            checked={selected.includes(type.id)}
            onChange={(checked) => toggle(type.id, checked)}
          />
        ))}
      </div>
      {tests.length === 0 && (
        <PlacementForm types={selected} tests={[]} values={{}} onSubmit={submit.onSubmit} />
      )}
      {triedInvalid && !valid && (
        <p role="alert" className={onboardingStyles.alert}>
          Choose at least one exercise type besides Finishers.
        </p>
      )}
      <PlacementAlerts failed={submit.failed} blocked={false} saveErrorMessage={copy.saveError} />
    </Screen>
  )
}
