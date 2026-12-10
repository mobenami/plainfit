import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { catalogFor } from '../i18n/catalog'
import { formatsFor } from '../i18n/formats'
import { assignProgram } from './placement'
import { dayExercises, dayLabel } from './program'

const en = formatsFor('en')

const names = (results: { pushUpsMax: number; squats60s: number; plankSec: number }) => {
  const { programSlug, chainLevels } = assignProgram(results, catalog)
  return dayExercises(programSlug, chainLevels, catalog, en).map((d) => [
    d.label,
    d.exercises.map((e) => e.name),
  ])
}

describe('dayExercises', () => {
  it('lists each day in slot order at the starting levels (spec AC28)', () => {
    expect(names({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })).toEqual([
      ['Workout A: Push, legs and hips', ['Bodyweight Squat', 'Knee Push-up', 'Glute Bridge', 'Superman', 'Plank']],
      [
        'Workout B: Push, legs and core',
        ['Bodyweight Squat', 'Knee Push-up', 'Calf Raise', 'Superman', 'Dead Bug', 'Knee Side Plank'],
      ],
    ])
  })

  it('resolves an advanced program, finishers included', () => {
    expect(names({ pushUpsMax: 25, squats60s: 45, plankSec: 90 })).toEqual([
      [
        'Workout A: Push, legs and hips',
        [
          'Decline Push-up',
          'Bulgarian Split Squat',
          'Table Inverted Row',
          'Elevated Single-leg Hip Thrust',
          'Long-lever Plank',
          'Burpee',
        ],
      ],
      [
        'Workout B: Shoulders, legs and core',
        [
          'Elevated Pike Push-up',
          'Bulgarian Split Squat',
          'Decline Push-up',
          'Table Inverted Row',
          'Single-leg Calf Raise',
          'Hollow Hold',
          'Side Plank',
          'Mountain Climbers',
        ],
      ],
    ])
  })

  it('falls back to the slot default level for a chain without a saved level', () => {
    const [dayA] = dayExercises('beginner_3x', [], catalog, en)
    expect(dayA?.exercises.map((e) => e.name)).toEqual([
      'Chair-assisted Squat',
      'Incline Push-up',
      'Glute Bridge',
      'Superman',
      'Knee Plank',
    ])
  })
})

describe('dayLabel (history spec AC8, AC12, AC14)', () => {
  it('labels a stored workout by its program and day', () => {
    expect(dayLabel('beginner_3x', 'B', catalog, en)).toBe('Workout B: Push, legs and core')
    expect(dayLabel('intermediate_3x', 'B', catalog, en)).toBe('Workout B: Shoulders, legs and core')
  })

  it('throws for a day the catalog does not have', () => {
    expect(() => dayLabel('beginner_3x', 'C', catalog, en)).toThrow('Day C missing for beginner_3x')
  })
})

describe('Hebrew labels and names (Hebrew language support spec AC9, AC10)', () => {
  it('labels a day with a Hebrew day letter and name, and lists Hebrew exercise names', () => {
    const [dayA] = dayExercises('beginner_3x', [], catalogFor('he'), formatsFor('he'))
    expect(dayA?.label).toBe('אימון א׳: דחיקה, רגליים ואגן')
    expect(dayA?.exercises[0]?.name).toBe('סקוואט בעזרת כיסא')
    expect(dayLabel('intermediate_3x', 'B', catalogFor('he'), formatsFor('he'))).toBe('אימון ב׳: כתפיים, רגליים וליבה')
  })
})

describe('dayExercises with a selection (exercise types spec AC9, AC13)', () => {
  it('lists the adapted days: dropped types gone, an added slot before the finisher', () => {
    const days = dayExercises('advanced_3x', [{ chain: 'hinge', level: 2 }], catalog, en, ['hinge', 'finishers'])
    expect(days.map((d) => d.exercises.map((e) => e.slug))).toEqual([
      ['single_leg_glute_bridge', 'burpee'],
      ['single_leg_glute_bridge', 'mountain_climbers'],
    ])
  })
})
