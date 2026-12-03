import { describe, expect, it } from 'vitest'
import { parsePlacementForm } from './parsePlacementForm'

function form(values: Record<string, string>) {
  const data = new FormData()
  for (const [k, v] of Object.entries(values)) data.set(k, v)
  return data
}

describe('parsePlacementForm', () => {
  it('reads whole numbers from 0 to 999', () => {
    expect(parsePlacementForm(form({ pushUps: '0', squats: '25', plankSec: '999' }))).toEqual({
      pushUpsMax: 0,
      squats60s: 25,
      plankSec: 999,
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
    expect(parsePlacementForm(form(values))).toBeNull()
  })
})
