import { describe, expect, it } from 'vitest'
import seedSql from '../../../supabase/seed.sql?raw'
import { catalog, exerciseAt, exerciseBySlug } from '.'
import { parseSeed } from './parseSeed'

describe('bundled catalog', () => {
  it('matches supabase/seed.sql (run `npm run catalog:generate` after changing the seed)', () => {
    expect(catalog).toEqual(parseSeed(seedSql))
  })

  it('has the full catalog', () => {
    expect(catalog.exercises).toHaveLength(37)
    expect(catalog.programs).toHaveLength(3)
    expect(catalog.programDays).toHaveLength(6)
    expect(catalog.programSlots).toHaveLength(38)
    expect(catalog.placementRules).toHaveLength(14)
  })

  it('keeps seed values', () => {
    expect(exerciseBySlug('archer_push_up')).toMatchObject({ chain: 'push', level: 7, perSide: true })
    expect(catalog.programs.find((p) => p.slug === 'beginner_3x')).toMatchObject({
      name: 'Beginner Full Body',
      daysPerWeek: 3,
      estMinutes: 20,
    })
    expect(
      catalog.placementRules.find((r) => r.test === 'push_ups_max' && r.minResult === 41),
    ).toMatchObject({ maxResult: null, startLevel: 7 })
  })

  it('names each workout by what it trains (workout names spec AC1, AC9)', () => {
    const names = Object.fromEntries(
      catalog.programDays.map((d) => [`${d.programSlug} ${d.dayCode}`, d.name]),
    )
    expect(names).toEqual({
      'beginner_3x A': 'Push, legs and hips',
      'beginner_3x B': 'Push, legs and core',
      'intermediate_3x A': 'Push, legs and hips',
      'intermediate_3x B': 'Shoulders, legs and core',
      'advanced_3x A': 'Push, legs and hips',
      'advanced_3x B': 'Shoulders, legs and core',
    })
    expect(catalog.programDays.some((d) => d.name.startsWith('Full Body'))).toBe(false)
  })

  it('looks exercises up by chain and level, and throws for unknown ones', () => {
    expect(exerciseAt('plank', 2).name).toBe('Plank')
    expect(() => exerciseAt('plank', 9)).toThrow()
    expect(() => exerciseBySlug('nope')).toThrow()
  })
})
