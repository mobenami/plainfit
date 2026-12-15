import { describe, expect, it } from 'vitest'
import type { PlacementStep } from '../../domain/exerciseTypes'
import { earlierSteps, exerciseTestStep, isLastStep, nextStepPath, previousStepPath, stepPaths } from './steps'

const ALL: PlacementStep[] = ['push-ups', 'squats', 'plank']
const PUSH_PLANK: PlacementStep[] = ['push-ups', 'plank']

describe('placement steps (exercise types spec AC3-AC5)', () => {
  it.each([
    [ALL, 'push-ups', '/onboarding/squats'],
    [ALL, 'squats', '/onboarding/plank'],
    [ALL, 'plank', null],
    [PUSH_PLANK, 'push-ups', '/onboarding/plank'],
    [['squats'], 'squats', null],
  ] as const)('nextStepPath(%o, %s) → %s', (tests, step, expected) => {
    expect(nextStepPath('/onboarding', tests, step)).toBe(expected)
  })

  it.each([
    [ALL, 'push-ups', '/onboarding/exercises'],
    [ALL, 'squats', '/onboarding/push-ups'],
    [PUSH_PLANK, 'plank', '/onboarding/push-ups'],
    [['plank'], 'plank', '/onboarding/exercises'],
  ] as const)('previousStepPath(%o, %s) → %s', (tests, step, expected) => {
    expect(previousStepPath('/onboarding', tests, step, '/onboarding/exercises')).toBe(expected)
  })

  it.each([
    [ALL, 'plank', true],
    [ALL, 'squats', false],
    [['squats'], 'squats', true],
    [PUSH_PLANK, 'push-ups', false],
  ] as const)('isLastStep(%o, %s) → %s', (tests, step, expected) => {
    expect(isLastStep(tests, step)).toBe(expected)
  })

  it.each([
    [ALL, 'push-ups', []],
    [ALL, 'plank', ['push-ups', 'squats']],
    [PUSH_PLANK, 'plank', ['push-ups']],
    [PUSH_PLANK, 'squats', []],
  ] as const)('earlierSteps(%o, %s) → %o', (tests, step, expected) => {
    expect(earlierSteps(tests, step)).toEqual(expected)
  })
})

// Choose individual exercises spec AC8: placement steps, then each exercise test.
describe('steps with exercise tests', () => {
  const steps = stepPaths(['push-ups'], ['knee_push_up', 'superman'])

  it('lists placement steps first, then test/<slug>', () => {
    expect(steps).toEqual(['push-ups', 'test/knee_push_up', 'test/superman'])
    expect(exerciseTestStep('superman')).toBe('test/superman')
  })

  it.each([
    ['push-ups', '/onboarding/test/knee_push_up'],
    ['test/knee_push_up', '/onboarding/test/superman'],
    ['test/superman', null],
  ])('nextStepPath from %s → %s', (step, expected) => {
    expect(nextStepPath('/onboarding', steps, step)).toBe(expected)
  })

  it('goes back through them, and only the last one is last', () => {
    expect(previousStepPath('/exercises', steps, 'test/knee_push_up', '/exercises')).toBe('/exercises/push-ups')
    expect(isLastStep(steps, 'test/superman')).toBe(true)
    expect(isLastStep(steps, 'test/knee_push_up')).toBe(false)
    expect(earlierSteps(steps, 'test/superman')).toEqual(['push-ups', 'test/knee_push_up'])
  })
})
