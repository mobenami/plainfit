import { describe, expect, it } from 'vitest'
import { parsePlacementForm } from './parsePlacementForm'

const ALL = 'push,shoulder,squat,hinge,calves,pull,plank,core_front,side_plank,finishers'

function form(values: Record<string, string>) {
  const data = new FormData()
  for (const [k, v] of Object.entries(values)) data.set(k, v)
  return data
}

const allTests = (values: Record<string, string>) => form({ types: ALL, tests: 'push-ups,squats,plank', ...values })

describe('parsePlacementForm', () => {
  it('reads whole numbers from 0 to 999 for all three tests', () => {
    expect(parsePlacementForm(allTests({ pushUps: '0', squats: '25', plankSec: '999' }))).toEqual({
      types: ALL.split(','),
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
    const parsed = parsePlacementForm(form({ types: 'push,plank,pull', tests: 'plank,push-ups', pushUps: '7', plankSec: '40' }))
    expect(parsed).toEqual({
      types: ['push', 'pull', 'plank'],
      tests: ['push-ups', 'plank'],
      results: { pushUpsMax: 7, squats60s: null, plankSec: 40 },
    })
  })

  it('reads no tests at all (the exercises screen submits)', () => {
    expect(parsePlacementForm(form({ types: 'pull', tests: '' }))).toEqual({
      types: ['pull'],
      tests: [],
      results: { pushUpsMax: null, squats60s: null, plankSec: null },
    })
  })

  it.each([
    ['a missing field for a listed test', { types: 'push,plank', tests: 'push-ups,plank', pushUps: '7' }],
    ['a value for a test not run', { types: 'pull', tests: '', squats: '20' }],
    ['no types field', { tests: '' }],
    ['no tests field', { types: 'pull' }],
    ['only Finishers', { types: 'finishers', tests: '' }],
    ['no types', { types: '', tests: '' }],
    ['an unknown type', { types: 'pull,jumping', tests: '' }],
    ['an unknown test', { types: 'pull', tests: 'lunges' }],
    ['a repeated test', { types: 'push', tests: 'push-ups,push-ups', pushUps: '3' }],
  ])('rejects %s', (_name, values) => {
    expect(parsePlacementForm(form(values))).toBeNull()
  })
})
