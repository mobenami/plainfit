import type { ReactNode } from 'react'
import { Form } from 'react-router'
import { exerciseTestField, PLACEMENT_FIELDS, SELECTION_FIELDS } from '../../app/parsePlacementForm'
import type { Equipment } from '../../data/catalog/types'
import type { ExerciseType, PlacementStep } from '../../domain/exerciseTypes'
import styles from '../Onboarding.module.css'

export const PLACEMENT_FORM_ID = 'placement-form'

interface PlacementFormProps {
  types: readonly ExerciseType[]
  /** Sent with every submission: the field is required (pull-up bar plan). */
  equipment: readonly Equipment[]
  tests: readonly PlacementStep[]
  /** The picked exercises (choose individual exercises spec): always sent. */
  picks: readonly string[]
  /** The exercise tests run (AC7): always sent. */
  exerciseTests: readonly string[]
  /** The answers to send: one per test in `tests` and per exercise test. */
  values: { pushUps?: number; squats?: number; plankSec?: number; exerciseResults?: Record<string, number> }
  onSubmit?: () => void
  children?: ReactNode
}

/**
 * The placement submission as hidden fields, posted to the current route's
 * action (exercise types plan, decision 7). The submit button lives in the
 * screen's actions and points here with `form={PLACEMENT_FORM_ID}`.
 */
export function PlacementForm({
  types,
  equipment,
  tests,
  picks,
  exerciseTests,
  values,
  onSubmit,
  children,
}: PlacementFormProps) {
  return (
    <Form method="post" id={PLACEMENT_FORM_ID} className={styles.form} onSubmit={onSubmit}>
      <input type="hidden" name={SELECTION_FIELDS.types} value={types.join(',')} />
      <input type="hidden" name={SELECTION_FIELDS.equipment} value={equipment.join(',')} />
      <input type="hidden" name={SELECTION_FIELDS.tests} value={tests.join(',')} />
      <input type="hidden" name={SELECTION_FIELDS.picks} value={picks.join(',')} />
      <input type="hidden" name={SELECTION_FIELDS.exerciseTests} value={exerciseTests.join(',')} />
      {tests.includes('push-ups') && values.pushUps !== undefined && (
        <input type="hidden" name={PLACEMENT_FIELDS.pushUpsMax} value={values.pushUps} />
      )}
      {tests.includes('squats') && values.squats !== undefined && (
        <input type="hidden" name={PLACEMENT_FIELDS.squats60s} value={values.squats} />
      )}
      {tests.includes('plank') && values.plankSec !== undefined && (
        <input type="hidden" name={PLACEMENT_FIELDS.plankSec} value={values.plankSec} />
      )}
      {exerciseTests.map((slug) => {
        const value = values.exerciseResults?.[slug]
        return value === undefined ? null : (
          <input key={slug} type="hidden" name={exerciseTestField(slug)} value={value} />
        )
      })}
      {children}
    </Form>
  )
}
