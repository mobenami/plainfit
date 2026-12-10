import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import type { Equipment } from '../data/catalog/types'
import {
  availableTopLevel,
  canDo,
  historySince,
  isEquipment,
  normalizeEquipment,
  sameEquipment,
  shownExercise,
  shownLevel,
} from './equipment'

const BAR: Equipment[] = ['pull_up_bar']
const NONE: Equipment[] = []

describe('shownLevel and shownExercise (pull-up bar spec AC4, AC12)', () => {
  it.each([
    ['pull 3, no bar', 'pull', 3, NONE, 3, 'prone_ytw'],
    ['pull 3, bar', 'pull', 3, BAR, 3, 'prone_ytw'],
    ['pull 5, no bar', 'pull', 5, NONE, 5, 'table_inverted_row'],
    ['pull 5, bar', 'pull', 5, BAR, 5, 'table_inverted_row'],
    ['pull 6, no bar', 'pull', 6, NONE, 5, 'table_inverted_row'],
    ['pull 6, bar', 'pull', 6, BAR, 6, 'scapular_pull_up'],
    ['pull 7, no bar', 'pull', 7, NONE, 5, 'table_inverted_row'],
    ['pull 7, bar', 'pull', 7, BAR, 7, 'negative_pull_up'],
    ['pull 8, no bar', 'pull', 8, NONE, 5, 'table_inverted_row'],
    ['pull 8, bar', 'pull', 8, BAR, 8, 'pull_up'],
    ['push 7 (no equipment levels), no bar', 'push', 7, NONE, 7, 'archer_push_up'],
  ] as const)('%s → level %i', (_name, chain, level, equipment, shown, slug) => {
    expect(shownLevel(catalog, chain, level, equipment)).toBe(shown)
    expect(shownExercise(catalog, chain, level, equipment).slug).toBe(slug)
  })

  it('throws for a level the chain does not have', () => {
    expect(() => shownLevel(catalog, 'pull', 9, BAR)).toThrow('No exercise for chain pull at level 9')
    expect(() => shownLevel(catalog, 'nope', 1, BAR)).toThrow()
  })
})

describe('availableTopLevel (pull-up bar spec AC9, AC10)', () => {
  it.each([
    ['pull with the bar', 'pull', BAR, 8],
    ['pull without the bar', 'pull', NONE, 5],
    ['push either way', 'push', NONE, 7],
    ['push with the bar', 'push', BAR, 7],
  ] as const)('%s → %i', (_name, chain, equipment, top) => {
    expect(availableTopLevel(catalog, chain, equipment)).toBe(top)
  })
})

describe('historySince (pull-up bar spec AC13)', () => {
  const LEVEL_AT = '2026-12-01T08:00:00.000Z'
  const BEFORE = '2026-11-30T08:00:00.000Z'
  const AFTER = '2026-12-02T08:00:00.000Z'
  it.each([
    ['pull 7, toggled after the level change → the toggle', 'pull', 7, AFTER, AFTER],
    ['pull 7, level changed after the toggle → the level', 'pull', 7, BEFORE, LEVEL_AT],
    ['pull 6, toggled after → the toggle', 'pull', 6, AFTER, AFTER],
    ['pull 5, toggled after → the level (same exercise either way)', 'pull', 5, AFTER, LEVEL_AT],
    ['pull 3, toggled after → the level', 'pull', 3, AFTER, LEVEL_AT],
    ['pull 7, never toggled → the level', 'pull', 7, null, LEVEL_AT],
    ['another chain, toggled after → the level', 'push', 4, AFTER, LEVEL_AT],
  ] as const)('%s', (_name, chain, level, changedAt, expected) => {
    expect(historySince(catalog, chain, level, LEVEL_AT, changedAt)).toBe(expected)
  })
})

describe('equipment ids', () => {
  it('knows the pull-up bar only', () => {
    expect(isEquipment('pull_up_bar')).toBe(true)
    expect(isEquipment('rings')).toBe(false)
  })

  it('normalizes to known ids, without duplicates, in display order', () => {
    expect(normalizeEquipment(['pull_up_bar', 'rings', 'pull_up_bar'])).toEqual(['pull_up_bar'])
    expect(normalizeEquipment([])).toEqual([])
  })

  it('compares two lists as sets', () => {
    expect(sameEquipment(BAR, ['pull_up_bar', 'pull_up_bar'])).toBe(true)
    expect(sameEquipment(BAR, NONE)).toBe(false)
  })

  it('canDo: no equipment needed, or the user has it', () => {
    const pullUp = shownExercise(catalog, 'pull', 8, BAR)
    expect(canDo(pullUp, BAR)).toBe(true)
    expect(canDo(pullUp, NONE)).toBe(false)
    expect(canDo(shownExercise(catalog, 'pull', 5, NONE), NONE)).toBe(true)
  })
})
