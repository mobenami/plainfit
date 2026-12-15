import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { catalogFor } from '../i18n/catalog'
import { formatsFor } from '../i18n/formats'
import { ALL_TYPES } from './exerciseTypes'
import { assignProgram } from './placement'
import { dayExercises, dayLabel, estimatedMinutes } from './program'

const en = formatsFor('en')

const names = (results: { pushUpsMax: number; squats60s: number; plankSec: number }) => {
  const { programSlug, chainLevels } = assignProgram(results, catalog)
  return dayExercises(programSlug, chainLevels, catalog, en, ALL_TYPES, []).map((d) => [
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
    const [dayA] = dayExercises('beginner_3x', [], catalog, en, ALL_TYPES, [])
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
    const [dayA] = dayExercises('beginner_3x', [], catalogFor('he'), formatsFor('he'), ALL_TYPES, [])
    expect(dayA?.label).toBe('אימון א׳: דחיקה, רגליים ואגן')
    expect(dayA?.exercises[0]?.name).toBe('סקוואט בעזרת כיסא')
    expect(dayLabel('intermediate_3x', 'B', catalogFor('he'), formatsFor('he'))).toBe('אימון ב׳: כתפיים, רגליים וליבה')
  })
})

describe('dayExercises with a selection (exercise types spec AC9, AC13)', () => {
  it('lists the adapted days: dropped types gone, an added slot before the finisher', () => {
    const days = dayExercises('advanced_3x', [{ chain: 'hinge', level: 2 }], catalog, en, ['hinge', 'finishers'], [])
    expect(days.map((d) => d.exercises.map((e) => e.slug))).toEqual([
      ['single_leg_glute_bridge', 'burpee'],
      ['single_leg_glute_bridge', 'mountain_climbers'],
    ])
  })
})

describe('dayExercises with equipment (pull-up bar spec AC12)', () => {
  const pullOf = (equipment: Parameters<typeof dayExercises>[5]) =>
    dayExercises('advanced_3x', [{ chain: 'pull', level: 7 }], catalog, en, ['pull'], equipment).map(
      (d) => d.exercises.map((e) => e.slug),
    )

  it('shows Table Inverted Row for stored level 7 without the bar', () => {
    expect(pullOf([])).toEqual([['table_inverted_row'], ['table_inverted_row']])
  })

  it('shows Negative Pull-up for stored level 7 with the bar', () => {
    expect(pullOf(['pull_up_bar'])).toEqual([['negative_pull_up'], ['negative_pull_up']])
  })
})

// Choose individual exercises spec AC12, AC15.
describe('dayExercises with picks (AC12)', () => {
  it('shows each picked exercise itself, and lists the picks of each day', () => {
    const { programSlug, chainLevels } = assignProgram({ pushUpsMax: 14, squats60s: 30, plankSec: 45 }, catalog)
    const [a, b] = dayExercises(programSlug, chainLevels, catalog, en, ALL_TYPES, [], ['knee_push_up', 'diamond_push_up'])
    expect(a?.exercises.slice(0, 2).map((e) => e.name)).toEqual(['Knee Push-up', 'Diamond Push-up'])
    expect(a?.pickedSlugs).toEqual(['knee_push_up', 'diamond_push_up'])
    expect(b?.pickedSlugs).toEqual([])
  })
})

describe('estimatedMinutes (AC15)', () => {
  const intermediate = catalog.programs.find((p) => p.slug === 'intermediate_3x')
  if (!intermediate) throw new Error('test program missing')
  it.each([
    [6, 30],
    [7, 35],
    [5, 25],
    [1, 5],
    [0, 5],
  ])('Intermediate A with %i exercises → about %i min', (count, minutes) => {
    expect(estimatedMinutes(intermediate, 'A', count, catalog)).toBe(minutes)
  })

  it('throws for a day the program lacks', () => {
    expect(() => estimatedMinutes(intermediate, 'Z', 3, catalog)).toThrow()
  })
})
