import { useState, type MouseEvent } from 'react'
import { useNavigate, useRouteLoaderData } from 'react-router'
import type { ExercisesData } from '../app/exercisesRoute'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { ExerciseThumbnail } from '../components/ExerciseThumbnail'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import {
  automaticTypes,
  EXERCISE_TYPES,
  isValidWorkoutSelection,
  normalizePicks,
  selectionSteps,
  setAutomatic,
  setPick,
  typeExercises,
  type ExerciseType,
  type Selection,
} from '../domain/exerciseTypes'
import { canDo, EQUIPMENT, normalizeEquipment } from '../domain/equipment'
import { catalog } from '../data/catalog'
import type { Equipment } from '../data/catalog/types'
import { useCatalog, useT } from '../hooks/useLanguage'
import { stepPaths } from './placement/steps'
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
  /**
   * `/onboarding/exercises` or `/exercises`: groups of "Automatic" and each
   * type's exercises (choose individual exercises spec AC1-AC8).
   */
  mode: keyof typeof MODES
}

export function ExerciseTypesScreen({ mode }: ExerciseTypesScreenProps) {
  const copy = MODES[mode]
  const t = useT()
  const text = t.exerciseTypesScreen
  const title = mode === 'onboarding' ? text.onboardingTitle : text.settingsTitle
  const line = mode === 'onboarding' ? text.onboardingLine : text.settingsLine
  const shown = useCatalog()
  const { setDraft, types, picks, equipment } = useOnboardingDraft()
  const saved = useRouteLoaderData<ExercisesData>('exercises')
  const [selection, setSelection] = useState<Selection>(() => ({
    types,
    picks: normalizePicks(picks, types, catalog),
  }))
  // Not an exercise type: never counts toward a valid selection or adds a test (pull-up bar spec AC7).
  const [owned, setOwned] = useState<Equipment[]>(equipment)
  const [triedInvalid, setTriedInvalid] = useState(false)
  const submit = usePlacementSubmit()
  const navigate = useNavigate()

  // AC4 on the available items (plan decision 5).
  const valid = isValidWorkoutSelection(selection, owned, catalog)
  // AC7: onboarding tests everything it needs; settings only what has no
  // level or test yet (`saved` is the `/exercises` loader).
  const { tests, exerciseTests } = selectionSteps({
    selection,
    equipment: owned,
    levels: (saved?.chainsWithLevel ?? []).map((chain) => ({ chain })),
    takenSteps: saved?.takenSteps ?? [],
    testedExercises: saved?.testedExercises ?? [],
    catalog,
  })
  const steps = stepPaths(tests, exerciseTests)
  const automatic = automaticTypes(selection.types, selection.picks, catalog)

  const toggleAutomatic = (type: ExerciseType, checked: boolean) => {
    submit.dismiss()
    setSelection((current) => setAutomatic(current, type, checked, catalog))
  }
  const togglePick = (slug: string, checked: boolean) => {
    submit.dismiss()
    setSelection((current) => setPick(current, slug, checked, catalog))
  }

  const toggleEquipment = (item: Equipment, checked: boolean) => {
    submit.dismiss()
    setOwned((current) => normalizeEquipment(checked ? [...current, item] : current.filter((e) => e !== item)))
  }

  const next = () => {
    if (!valid) {
      setTriedInvalid(true)
      return
    }
    setDraft({
      types: selection.types,
      picks: selection.picks,
      equipment: owned,
      tests,
      exerciseTests,
      viaSelection: mode === 'onboarding',
    })
    navigate(`${copy.basePath}/${steps[0]}`)
  }
  // AC2: an invalid selection doesn't submit; the alert says why.
  const guardSubmit = (event: MouseEvent<HTMLButtonElement>) => {
    if (valid) return
    event.preventDefault()
    setTriedInvalid(true)
  }

  const actions =
    steps.length > 0 ? (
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
      {EXERCISE_TYPES.map((type) => (
        // A fieldset is a group named by its legend (AC1).
        <fieldset key={type.id} className={styles.group}>
          <legend className={styles.legend}>{t.exerciseTypes[type.id]}</legend>
          <div className={styles.list}>
            <Checkbox
              label={text.automatic}
              checked={automatic.includes(type.id)}
              onChange={(checked) => toggleAutomatic(type.id, checked)}
            />
            {typeExercises(type.id, shown).map((exercise) => {
              // AC5: bar exercises need the pull-up bar checked below.
              const available = canDo(exercise, owned)
              return (
                <Checkbox
                  key={exercise.slug}
                  label={exercise.name}
                  leading={<ExerciseThumbnail slug={exercise.slug} />}
                  checked={selection.picks.includes(exercise.slug)}
                  disabled={!available}
                  hint={available ? undefined : text.needsBar}
                  onChange={(checked) => togglePick(exercise.slug, checked)}
                />
              )
            })}
          </div>
        </fieldset>
      ))}
      <section aria-labelledby="equipment-heading" className={styles.section}>
        <h2 id="equipment-heading" className={styles.heading}>
          {text.equipmentHeading}
        </h2>
        <p className={onboardingStyles.text}>{text.equipmentLine}</p>
        <div className={styles.list}>
          {EQUIPMENT.map((item) => (
            <Checkbox
              key={item}
              label={t.equipment[item]}
              checked={owned.includes(item)}
              onChange={(checked) => toggleEquipment(item, checked)}
            />
          ))}
        </div>
      </section>
      {steps.length === 0 && (
        <PlacementForm
          types={selection.types}
          equipment={owned}
          tests={[]}
          picks={selection.picks}
          exerciseTests={[]}
          values={{}}
          onSubmit={submit.onSubmit}
        />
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
