import { describe, expect, it } from 'vitest'
import { catalog } from '../data/catalog'
import {
  ADDED_POSITION_BASE,
  ALL_TYPES,
  adaptedDaySlots,
  isValidSelection,
  levelsForSelection,
  normalizeSelection,
  programChains,
  retestTestsText,
  slotFor,
  testsFor,
  testsNeeded,
  type ExerciseType,
} from './exerciseTypes'

/** A day as "chain position sets min-max rest". */
const day = (programSlug: string, dayCode: string, types: readonly ExerciseType[]) =>
  adaptedDaySlots(programSlug, dayCode, types, catalog).map(
    (s) => `${s.chain} ${s.position} ${s.sets} ${s.targetMin}-${s.targetMax} ${s.restSec}${s.isFinisher ? ' fin' : ''}`,
  )

describe('isValidSelection (exercise types spec AC2)', () => {
  it.each([
    [[], false],
    [['finishers'], false],
    [['pull'], true],
    [['finishers', 'side_plank'], true],
    [ALL_TYPES, true],
  ] as const)('%o → %s', (types, valid) => {
    expect(isValidSelection(types)).toBe(valid)
  })
})

describe('normalizeSelection', () => {
  it('orders by type and drops duplicates', () => {
    expect(normalizeSelection(['finishers', 'pull', 'push', 'pull'])).toEqual(['push', 'pull', 'finishers'])
  })
})

describe('testsFor (AC3)', () => {
  it.each([
    [ALL_TYPES, ['push-ups', 'squats', 'plank']],
    [['plank', 'push'], ['push-ups', 'plank']],
    [['squat', 'pull'], ['squats']],
    [['pull', 'hinge', 'finishers'], []],
  ] as const)('%o → %o', (types, tests) => {
    expect(testsFor(types)).toEqual(tests)
  })
})

describe('adaptedDaySlots (AC10-AC12)', () => {
  it('every type selected: both workouts exactly as in the catalog', () => {
    for (const program of catalog.programs) {
      for (const dayCode of ['A', 'B']) {
        const catalogDay = catalog.programSlots
          .filter((s) => s.programSlug === program.slug && s.dayCode === dayCode)
          .toSorted((a, b) => a.position - b.position)
        expect(adaptedDaySlots(program.slug, dayCode, ALL_TYPES, catalog)).toEqual(catalogDay)
      }
    }
  })

  it('AC10: Intermediate without Push drops push from A and leaves B as it is', () => {
    const types = ALL_TYPES.filter((t) => t !== 'push')
    expect(day('intermediate_3x', 'A', types)).toEqual([
      'squat 2 3 8-12 90',
      'pull 3 3 10-15 75',
      'hinge 4 3 8-12 75',
      'plank 5 3 30-45 60',
      'climbers 6 2 30-40 30 fin',
    ])
    expect(day('intermediate_3x', 'B', types)).toEqual(day('intermediate_3x', 'B', ALL_TYPES))
  })

  it('AC10: a type the catalog doesn\'t use on a non-empty day is not added', () => {
    // Beginner with Push and Shoulders: push fills both days, so Shoulders is never added.
    expect(day('beginner_3x', 'A', ['push', 'shoulder'])).toEqual(['push 2 2 6-10 60'])
    expect(day('beginner_3x', 'B', ['push', 'shoulder'])).toEqual(['push 2 2 6-10 60'])
  })

  it('AC12: Intermediate, only Push: B gets Push copied from A', () => {
    expect(day('intermediate_3x', 'A', ['push'])).toEqual(['push 1 3 8-12 90'])
    expect(day('intermediate_3x', 'B', ['push'])).toEqual(['push 100 3 8-12 90'])
  })

  it('AC12: Beginner, only Shoulders: both days copy Intermediate B (the nearest program)', () => {
    expect(day('beginner_3x', 'A', ['shoulder'])).toEqual(['shoulder 101 3 6-10 90'])
    expect(day('beginner_3x', 'B', ['shoulder'])).toEqual(['shoulder 101 3 6-10 90'])
    expect(adaptedDaySlots('beginner_3x', 'A', ['shoulder'], catalog)[0]?.defaultLevel).toBe(1)
  })

  it('AC12: Advanced, Hips + Finishers: B gets Hips copied from A, before its finisher', () => {
    expect(day('advanced_3x', 'A', ['hinge', 'finishers'])).toEqual(['hinge 4 3 8-12 90', 'burpee 6 3 30-45 30 fin'])
    expect(day('advanced_3x', 'B', ['hinge', 'finishers'])).toEqual(['hinge 103 3 8-12 90', 'climbers 8 3 30-45 30 fin'])
    expect(adaptedDaySlots('advanced_3x', 'B', ['hinge', 'finishers'], catalog)[0]?.defaultLevel).toBe(3)
  })

  it('AC11: an empty day gets every selected non-finisher type, in type order', () => {
    // Intermediate B has no push or hinge: both are added, push first.
    expect(day('intermediate_3x', 'B', ['hinge', 'push'])).toEqual(['push 100 3 8-12 90', 'hinge 103 3 8-12 75'])
  })

  it('Finishers unselected: finishers are dropped', () => {
    expect(day('intermediate_3x', 'A', ALL_TYPES.filter((t) => t !== 'finishers'))).not.toContain(
      'climbers 6 2 30-40 30 fin',
    )
  })

  // Beginner B has no shoulder, hinge or plank slot, so each is added there.
  it.each([
    ['shoulder', 1],
    ['hinge', 3],
    ['plank', 6],
  ] as const)('AC14: an added %s slot sits at 100 + its type index (%i)', (type, index) => {
    expect(adaptedDaySlots('beginner_3x', 'B', [type], catalog).map((s) => s.position)).toEqual([
      ADDED_POSITION_BASE + index,
    ])
  })
})

describe('slotFor (AC21)', () => {
  it('finds a catalog slot', () => {
    expect(slotFor('intermediate_3x', 'A', 6, catalog)).toMatchObject({ chain: 'climbers', isFinisher: true })
  })

  it('rebuilds an added slot from its position alone, whatever the selection is now', () => {
    expect(slotFor('intermediate_3x', 'B', 100, catalog)).toEqual(
      adaptedDaySlots('intermediate_3x', 'B', ['push'], catalog)[0],
    )
  })

  it.each([0, 9, 109, 150])('throws for a position with no slot (%i)', (position) => {
    expect(() => slotFor('beginner_3x', 'A', position, catalog)).toThrow()
  })
})

describe('programChains', () => {
  it('lists the adapted program\'s chains, Workout A then B', () => {
    expect(programChains('beginner_3x', ['shoulder', 'pull'], catalog)).toEqual(['pull'])
    expect(programChains('beginner_3x', ['shoulder'], catalog)).toEqual(['shoulder'])
    expect(programChains('intermediate_3x', ['push', 'calves', 'finishers'], catalog)).toEqual([
      'push',
      'climbers',
      'calves',
      'burpee',
    ])
  })
})

describe('testsNeeded (AC17, AC18)', () => {
  it('asks for a newly selected tested type without a level', () => {
    expect(testsNeeded(['push', 'squat', 'pull'], [{ chain: 'squat' }, { chain: 'pull' }])).toEqual(['push-ups'])
  })

  it('a re-added type keeps its level: no test', () => {
    expect(testsNeeded(ALL_TYPES, [{ chain: 'push' }, { chain: 'squat' }, { chain: 'plank' }])).toEqual([])
  })

  it('an unselected tested type needs no test', () => {
    expect(testsNeeded(['pull'], [])).toEqual([])
  })
})

describe('levelsForSelection (AC17, AC19)', () => {
  const noTest = () => null

  it('gives an untested type in the workouts its slot\'s default level', () => {
    expect(
      levelsForSelection({
        programSlug: 'intermediate_3x',
        types: ['pull', 'calves'],
        levels: [{ chain: 'pull' }],
        testLevel: noTest,
        catalog,
      }),
    ).toEqual([{ chain: 'calves', level: 2 }])
  })

  it('gives no level to a type the workouts don\'t use', () => {
    // Beginner with Pull and Shoulders: Pull fills both days, so Shoulders is unused.
    expect(
      levelsForSelection({ programSlug: 'beginner_3x', types: ['pull', 'shoulder'], levels: [{ chain: 'pull' }], testLevel: noTest, catalog }),
    ).toEqual([])
  })

  it('uses the added slot\'s copied default level', () => {
    expect(
      levelsForSelection({ programSlug: 'beginner_3x', types: ['shoulder'], levels: [], testLevel: noTest, catalog }),
    ).toEqual([{ chain: 'shoulder', level: 1 }])
  })

  it('gives a tested type its level from the new test', () => {
    expect(
      levelsForSelection({
        programSlug: 'intermediate_3x',
        types: ['push', 'pull'],
        levels: [{ chain: 'pull' }],
        testLevel: (chain) => (chain === 'push' ? 5 : null),
        catalog,
      }),
    ).toEqual([{ chain: 'push', level: 5 }])
  })

  it('throws when a tested type has no test result', () => {
    expect(() =>
      levelsForSelection({ programSlug: 'intermediate_3x', types: ['push'], levels: [], testLevel: noTest, catalog }),
    ).toThrow()
  })

  it('leaves chains that already have a level alone', () => {
    expect(
      levelsForSelection({
        programSlug: 'intermediate_3x',
        types: ALL_TYPES,
        levels: catalog.programSlots.filter((s) => s.programSlug === 'intermediate_3x').map((s) => ({ chain: s.chain })),
        testLevel: noTest,
        catalog,
      }),
    ).toEqual([])
  })
})

describe('retestTestsText (AC24)', () => {
  it.each([
    [['push-ups', 'squats', 'plank'], 'push-ups, squats in 60 seconds and a plank hold'],
    [['plank', 'push-ups'], 'push-ups and a plank hold'],
    [['squats'], 'squats in 60 seconds'],
  ] as const)('%o → %s', (steps, text) => {
    expect(retestTestsText(steps)).toBe(text)
  })
})
