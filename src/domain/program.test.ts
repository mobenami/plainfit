import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import { assignProgram } from './placement'
import { dayExercises } from './program'

const names = (results: { pushUpsMax: number; squats60s: number; plankSec: number }) => {
  const { programSlug, chainLevels } = assignProgram(results, catalog)
  return dayExercises(programSlug, chainLevels, catalog).map((d) => [
    d.dayName,
    d.exercises.map((e) => e.name),
  ])
}

describe('dayExercises', () => {
  it('lists each day in slot order at the starting levels (spec AC28)', () => {
    expect(names({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })).toEqual([
      ['Full Body A', ['Bodyweight Squat', 'Knee Push-up', 'Glute Bridge', 'Superman', 'Plank']],
      [
        'Full Body B',
        ['Bodyweight Squat', 'Knee Push-up', 'Calf Raise', 'Superman', 'Dead Bug', 'Knee Side Plank'],
      ],
    ])
  })

  it('resolves an advanced program, finishers included', () => {
    expect(names({ pushUpsMax: 25, squats60s: 45, plankSec: 90 })).toEqual([
      [
        'Full Body A',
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
        'Full Body B',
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
    const [dayA] = dayExercises('beginner_3x', [], catalog)
    expect(dayA?.exercises.map((e) => e.name)).toEqual([
      'Chair-assisted Squat',
      'Incline Push-up',
      'Glute Bridge',
      'Superman',
      'Knee Plank',
    ])
  })
})
