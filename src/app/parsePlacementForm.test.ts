import { describe, expect, it } from 'vitest'
import { parsePlacementForm } from './parsePlacementForm'

const ALL = 'push,shoulder,squat,hinge,calves,pull,plank,core_front,side_plank,finishers'

function form(values: Record<string, string>) {
  const data = new FormData()
  for (const [k, v] of Object.entries(values)) data.set(k, v)
  return data
}

const allTests = (values: Record<string, string>) =>
  form({ types: ALL, equipment: '', tests: 'push-ups,squats,plank', ...values })

describe('parsePlacementForm', () => {
  it('reads whole numbers from 0 to 999 for all three tests', () => {
    expect(parsePlacementForm(allTests({ pushUps: '0', squats: '25', plankSec: '999' }))).toEqual({
      types: ALL.split(','),
      equipment: [],
      tests: ['push-ups', 'squats', 'plank'],
      results: { pushUpsMax: 0, squats60s: 25, plankSec: 999 },
    })
  })

  it.each([
    ['a missing field', { pushUps: '3', squats: '25' }],
    ['an empty field', { pushUps: '', squats: '25', plankSec: '40' }],
    ['a decimal', { pushUps: '3.5', squats: '25', plankSec: '40' }],
    ['a negative number', { pushUps: '-1', squats: '25', plankSec: '40' }],
    ['a value above 999', { pushUps: '3', squats: '1000', plankSec: '40' }],
    ['letters', { pushUps: '3', squats: '25', plankSec: 'abc' }],
  ])('rejects %s', (_name, values) => {
    expect(parsePlacementForm(allTests(values))).toBeNull()
  })

  // Exercise types spec AC3, AC4.
  it('reads a subset of tests, with null for the others', () => {
    const parsed = parsePlacementForm(form({ types: 'push,plank,pull', equipment: '', tests: 'plank,push-ups', pushUps: '7', plankSec: '40' }))
    expect(parsed).toEqual({
      types: ['push', 'pull', 'plank'],
      equipment: [],
      tests: ['push-ups', 'plank'],
      results: { pushUpsMax: 7, squats60s: null, plankSec: 40 },
    })
  })

  it('reads no tests at all (the exercises screen submits)', () => {
    expect(parsePlacementForm(form({ types: 'pull', equipment: '', tests: '' }))).toEqual({
      types: ['pull'],
      equipment: [],
      tests: [],
      results: { pushUpsMax: null, squats60s: null, plankSec: null },
    })
  })

  // Pull-up bar spec AC5, AC7: equipment rides along and never changes the tests.
  it('reads the equipment, normalized', () => {
    expect(parsePlacementForm(form({ types: 'pull', equipment: 'pull_up_bar,pull_up_bar', tests: '' }))?.equipment).toEqual([
      'pull_up_bar',
    ])
  })

  it.each([
    ['no equipment field', { types: 'pull', tests: '' }],
    ['unknown equipment', { types: 'pull', equipment: 'rings', tests: '' }],
    ['only equipment, no type', { types: '', equipment: 'pull_up_bar', tests: '' }],
  ])('rejects %s', (_name, values) => {
    expect(parsePlacementForm(form(values))).toBeNull()
  })

  it.each([
    ['a missing field for a listed test', { equipment: '', types: 'push,plank', tests: 'push-ups,plank', pushUps: '7' }],
    ['a value for a test not run', { equipment: '', types: 'pull', tests: '', squats: '20' }],
    ['no types field', { equipment: '', tests: '' }],
    ['no tests field', { equipment: '', types: 'pull' }],
    ['only Finishers', { equipment: '', types: 'finishers', tests: '' }],
    ['no types', { equipment: '', types: '', tests: '' }],
    ['an unknown type', { equipment: '', types: 'pull,jumping', tests: '' }],
    ['an unknown test', { equipment: '', types: 'pull', tests: 'lunges' }],
    ['a repeated test', { equipment: '', types: 'push', tests: 'push-ups,push-ups', pushUps: '3' }],
  ])('rejects %s', (_name, values) => {
    expect(parsePlacementForm(form(values))).toBeNull()
  })
})
