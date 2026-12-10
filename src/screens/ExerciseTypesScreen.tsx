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
import { useT } from '../hooks/useLanguage'
import styles from './ExerciseTypesScreen.module.css'
import onboardingStyles from './Onboarding.module.css'
import { PlacementAlerts } from './placement/PlacementAlerts'
import { PLACEMENT_FORM_ID, PlacementForm } from './placement/PlacementForm'
import { usePlacementSubmit } from './placement/usePlacementSubmit'

// Copy comes from the messages by mode (Hebrew language support spec AC9).
const MODES = {
  onboarding: { backTo: '/onboarding', basePath: '/onboarding', submitLabel: 'seeMyProgram', saveError: 'results' },
  settings: { backTo: '/', basePath: '/exercises', submitLabel: 'save', saveError: 'exercises' },
} as const

interface ExerciseTypesScreenProps {
  /** `/onboarding/exercises` (exercise types spec AC1-AC5) or `/exercises` (AC15-AC20). */
  mode: keyof typeof MODES
}

export function ExerciseTypesScreen({ mode }: ExerciseTypesScreenProps) {
  const copy = MODES[mode]
  const t = useT()
  const text = t.exerciseTypesScreen
  const title = mode === 'onboarding' ? text.onboardingTitle : text.settingsTitle
  const line = mode === 'onboarding' ? text.onboardingLine : text.settingsLine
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
      <Button onClick={next}>{t.common.next}</Button>
    ) : (
      <Button type="submit" form={PLACEMENT_FORM_ID} busy={submit.saving} onClick={guardSubmit}>
        {submit.failed ? t.common.tryAgain : t.placement.submit[copy.submitLabel]}
      </Button>
    )

  return (
    <Screen actions={actions}>
      <ScreenHeader title={title} backTo={copy.backTo} />
      <p className={onboardingStyles.text}>{line}</p>
      <div className={styles.list}>
        {EXERCISE_TYPES.map((type) => (
          <Checkbox
            key={type.id}
            label={t.exerciseTypes[type.id]}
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
          {text.invalid}
        </p>
      )}
      <PlacementAlerts failed={submit.failed} blocked={false} saveErrorMessage={t.placement.saveError[copy.saveError]} />
    </Screen>
  )
}
