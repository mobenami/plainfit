import catalogJson from './catalog.json'
import type { Catalog, Exercise } from './types'

export type * from './types'

// Safe: catalog.json is written by scripts/generate-catalog.ts from parseSeed's
// typed output, and catalog.test.ts fails if it differs from the seed. JSON
// imports widen string unions to string, which is the only reason for the cast.
export const catalog = catalogJson as Catalog

export function exerciseAt(chain: string, level: number, source: Catalog = catalog): Exercise {
  const exercise = source.exercises.find((e) => e.chain === chain && e.level === level)
  if (!exercise) throw new Error(`No exercise for chain ${chain} at level ${level}`)
  return exercise
}

export function exerciseBySlug(slug: string, source: Catalog = catalog): Exercise {
  const exercise = source.exercises.find((e) => e.slug === slug)
  if (!exercise) throw new Error(`No exercise with slug ${slug}`)
  return exercise
}
