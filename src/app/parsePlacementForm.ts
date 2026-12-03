import type { PlacementResults } from '../domain/placement'

export const PLACEMENT_MAX = 999

const FIELDS = {
  pushUpsMax: 'pushUps',
  squats60s: 'squats',
  plankSec: 'plankSec',
} as const satisfies Record<keyof PlacementResults, string>

function wholeInRange(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null
  const n = Number(value.trim())
  return n <= PLACEMENT_MAX ? n : null
}

/**
 * Reads the three placement results from the plank step's form. Every field
 * must be present and a whole number from 0 to 999; otherwise null.
 */
export function parsePlacementForm(form: FormData): PlacementResults | null {
  const pushUpsMax = wholeInRange(form.get(FIELDS.pushUpsMax))
  const squats60s = wholeInRange(form.get(FIELDS.squats60s))
  const plankSec = wholeInRange(form.get(FIELDS.plankSec))
  if (pushUpsMax === null || squats60s === null || plankSec === null) return null
  return { pushUpsMax, squats60s, plankSec }
}

export const PLACEMENT_FIELDS = FIELDS
