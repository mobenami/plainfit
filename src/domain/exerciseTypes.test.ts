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
  slotFor,
  testsFor,
  testsNeeded,
  type ExerciseType,
} from './exerciseTypes'
import {
  availablePicks,
  automaticTypes,
  FINISHER_CHAINS,
  isPickedPosition,
  isValidWorkoutSelection,
  normalizePicks,
  PICK_CHAINS,
  pickedExerciseAt,
  pickedPosition,
  retestTests,
  selectionSteps,
  setAutomatic,
  setPick,
  typeExercises,
  workoutTypes,
  type Selection,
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

// --- Choose individual exercises (specs/features/20261214-2113-choose-individual-exercises.md) ---

/** A day with picks as "chain position sets min-max rest". */
const pickedDay = (programSlug: string, dayCode: string, types: readonly ExerciseType[], picks: string[]) =>
  adaptedDaySlots(programSlug, dayCode, types, catalog, picks).map(
    (s) => `${s.chain} ${s.position} ${s.sets} ${s.targetMin}-${s.targetMax} ${s.restSec}${s.isFinisher ? ' fin' : ''}`,
  )

describe('type exercises (choose individual exercises spec AC1)', () => {
  it('lists 40 exercises: each type its chain in level order, Finishers its three chains', () => {
    const counts = Object.fromEntries(ALL_TYPES.map((t) => [t, typeExercises(t, catalog).length]))
    expect(counts).toEqual({
      push: 7, shoulder: 2, squat: 5, hinge: 3, calves: 2, pull: 8, plank: 4, core_front: 3, side_plank: 2, finishers: 4,
    })
    expect(typeExercises('push', catalog).map((e) => e.name)).toEqual([
      'Wall Push-up', 'Incline Push-up', 'Knee Push-up', 'Push-up', 'Decline Push-up', 'Diamond Push-up', 'Archer Push-up',
    ])
    expect(typeExercises('finishers', catalog).map((e) => e.name)).toEqual([
      'Jumping Jacks', 'Mountain Climbers', 'Half Burpee', 'Burpee',
    ])
  })

  it('pins every catalog chain, and every finisher slot uses a Finishers chain', () => {
    expect([...new Set(catalog.exercises.map((e) => e.chain))].toSorted()).toEqual([...PICK_CHAINS].toSorted())
    // Every finisher slot's chain is a Finishers chain (Jumping Jacks has no slot of its own).
    for (const chain of new Set(catalog.programSlots.filter((s) => s.isFinisher).map((s) => s.chain))) {
      expect(FINISHER_CHAINS).toContain(chain)
    }
  })

  it('gives every exercise its own picked position, and reads it back', () => {
    const positions = catalog.exercises.map((e) => pickedPosition(e))
    expect(new Set(positions).size).toBe(catalog.exercises.length)
    for (const exercise of catalog.exercises) {
      expect(isPickedPosition(pickedPosition(exercise))).toBe(true)
      expect(pickedExerciseAt(pickedPosition(exercise), catalog).slug).toBe(exercise.slug)
    }
    expect(pickedPosition({ chain: 'push', level: 3 })).toBe(1003)
    expect(isPickedPosition(108)).toBe(false)
    expect(() => pickedExerciseAt(1008, catalog)).toThrow()
  })
})

describe('setAutomatic and setPick (AC3)', () => {
  const empty: Selection = { types: [], picks: [] }

  it('picking selects the type; "Automatic" then clears its picks', () => {
    const picked = setPick(setPick(empty, 'knee_push_up', true, catalog), 'diamond_push_up', true, catalog)
    expect(picked).toEqual({ types: ['push'], picks: ['knee_push_up', 'diamond_push_up'] })
    expect(automaticTypes(picked.types, picked.picks, catalog)).toEqual([])
    const auto = setAutomatic(picked, 'push', true, catalog)
    expect(auto).toEqual({ types: ['push'], picks: [] })
    expect(automaticTypes(auto.types, auto.picks, catalog)).toEqual(['push'])
  })

  it('unchecking "Automatic" or the last pick leaves the type out; other types keep theirs', () => {
    const start: Selection = { types: ['push', 'pull'], picks: ['superman'] }
    expect(setAutomatic(start, 'push', false, catalog)).toEqual({ types: ['pull'], picks: ['superman'] })
    expect(setPick(start, 'superman', false, catalog)).toEqual({ types: ['push'], picks: [] })
  })

  it('normalizePicks keeps known picks of selected types once, in screen order', () => {
    expect(normalizePicks(['superman', 'nope', 'wall_push_up', 'superman', 'plank'], ['push', 'pull'], catalog)).toEqual([
      'wall_push_up',
      'superman',
    ])
  })
})

describe('workout types and validity with the bar (AC4, AC5, plan decision 5)', () => {
  const barOnly: Selection = { types: ['pull', 'finishers'], picks: ['pull_up', 'burpee'] }

  it.each([
    [[], ['finishers'], false],
    [['pull_up_bar'], ['pull', 'finishers'], true],
  ] as const)('bar picks with equipment %o use types %o (valid %s)', (equipment, types, valid) => {
    expect(workoutTypes(barOnly, equipment, catalog)).toEqual(types)
    expect(isValidWorkoutSelection(barOnly, equipment, catalog)).toBe(valid)
  })

  it('availablePicks drops bar exercises without the bar', () => {
    expect(availablePicks(['table_inverted_row', 'negative_pull_up'], [], catalog)).toEqual(['table_inverted_row'])
    expect(availablePicks(['table_inverted_row', 'negative_pull_up'], ['pull_up_bar'], catalog)).toEqual([
      'table_inverted_row',
      'negative_pull_up',
    ])
  })

  it.each([
    [{ types: [], picks: [] }, false],
    [{ types: ['finishers'], picks: ['burpee'] }, false],
    [{ types: ['push'], picks: ['knee_push_up'] }, true],
    [{ types: ['pull'], picks: [] }, true],
  ] as const)('%o valid: %s', (selection, valid) => {
    expect(isValidWorkoutSelection({ types: [...selection.types], picks: [...selection.picks] }, [], catalog)).toBe(valid)
  })
})

describe('selectionSteps (AC7)', () => {
  const steps = (
    selection: Selection,
    options: { levels?: string[]; taken?: ('push-ups' | 'squats' | 'plank')[]; tested?: string[]; bar?: boolean } = {},
  ) =>
    selectionSteps({
      selection,
      equipment: options.bar ? ['pull_up_bar'] : [],
      levels: (options.levels ?? []).map((chain) => ({ chain })),
      takenSteps: options.taken ?? [],
      testedExercises: options.tested ?? [],
      catalog,
    })

  it('the spec example: Push picked as Knee Push-up and Push-up, Squat Automatic, Plank left out', () => {
    expect(steps({ types: ['push', 'squat', 'hinge', 'pull'], picks: ['knee_push_up', 'push_up'] })).toEqual({
      tests: ['push-ups', 'squats'],
      exerciseTests: ['knee_push_up'],
    })
  })

  it.each([
    ['Automatic Push without a level', { types: ['push'], picks: [] }, {}, ['push-ups'], []],
    ['Automatic Push with a level', { types: ['push'], picks: [] }, { levels: ['push'] }, [], []],
    ['a picked Push-up already tested', { types: ['push'], picks: ['push_up'] }, { taken: ['push-ups'] }, [], []],
    ['a picked Plank not yet tested, plank level set', { types: ['plank'], picks: ['plank'] }, { levels: ['plank'] }, ['plank'], []],
    ['a tested Knee Push-up', { types: ['push'], picks: ['knee_push_up'] }, { tested: ['knee_push_up'] }, [], []],
    ['a bar pick without the bar', { types: ['pull', 'push'], picks: ['pull_up'] }, { levels: ['push'] }, [], []],
    ['a bar pick with the bar', { types: ['pull'], picks: ['pull_up'] }, { bar: true }, [], ['pull_up']],
    ['untested non-tested-type picks, in screen order', { types: ['pull', 'shoulder'], picks: ['superman', 'pike_push_up'] }, {}, [], ['pike_push_up', 'superman']],
  ] as const)('%s', (_name, selection, options, tests, exerciseTests) => {
    expect(
      steps({ types: [...selection.types], picks: [...selection.picks] }, {
        ...options,
        levels: 'levels' in options ? [...options.levels] : [],
        taken: 'taken' in options ? [...options.taken] : [],
        tested: 'tested' in options ? [...options.tested] : [],
      }),
    ).toEqual({ tests, exerciseTests })
  })
})

describe('adaptedDaySlots with picks (AC10, AC12, AC13)', () => {
  it('AC12: Intermediate with Push picked as Knee and Diamond Push-up: A has both, B is unchanged', () => {
    const picks = ['knee_push_up', 'diamond_push_up']
    expect(pickedDay('intermediate_3x', 'A', ALL_TYPES, picks)).toEqual([
      'push 1003 3 8-12 90',
      'push 1006 3 8-12 90',
      ...day('intermediate_3x', 'A', ALL_TYPES).slice(1),
    ])
    expect(pickedDay('intermediate_3x', 'B', ALL_TYPES, picks)).toEqual(day('intermediate_3x', 'B', ALL_TYPES))
  })

  it('AC10: Shoulders picked as Pike Push-up is only on Workout B', () => {
    expect(pickedDay('intermediate_3x', 'A', ALL_TYPES, ['pike_push_up'])).toEqual(day('intermediate_3x', 'A', ALL_TYPES))
    expect(pickedDay('intermediate_3x', 'B', ALL_TYPES, ['pike_push_up'])[0]).toBe('shoulder 1011 3 6-10 90')
  })

  it('AC13: picked finishers replace each day\'s finisher slot with its settings', () => {
    const picks = ['jumping_jacks', 'burpee']
    expect(pickedDay('intermediate_3x', 'A', ALL_TYPES, picks).slice(-2)).toEqual([
      'jacks 1091 2 30-40 30 fin',
      'burpee 1112 2 30-40 30 fin',
    ])
    expect(pickedDay('intermediate_3x', 'B', ALL_TYPES, picks).slice(-2)).toEqual([
      'jacks 1091 2 30-40 30 fin',
      'burpee 1112 2 30-40 30 fin',
    ])
  })

  it('the empty-day rule applies to a picked type: only Push picked fills both days', () => {
    expect(pickedDay('intermediate_3x', 'A', ['push'], ['knee_push_up'])).toEqual(['push 1003 3 8-12 90'])
    expect(pickedDay('intermediate_3x', 'B', ['push'], ['knee_push_up'])).toEqual(['push 1003 3 8-12 90'])
  })

  it('slotFor rebuilds picked slots from their position: catalog, added and finisher', () => {
    expect(slotFor('intermediate_3x', 'A', 1006, catalog)).toMatchObject({ chain: 'push', position: 1006, sets: 3, targetMin: 8, targetMax: 12, restSec: 90 })
    // Workout B has no Push slot: the added slot's settings (copied from A).
    expect(slotFor('intermediate_3x', 'B', 1003, catalog)).toMatchObject({ chain: 'push', position: 1003, sets: 3, targetMin: 8, targetMax: 12 })
    expect(slotFor('intermediate_3x', 'B', 1091, catalog)).toMatchObject({ chain: 'jacks', position: 1091, isFinisher: true, sets: 2, targetMin: 30 })
  })
})

describe('levels and retest tests with picks (AC21, AC23, plan decision 2)', () => {
  it('a picked tested chain gets a level only from its test; other chains as before', () => {
    const base = { programSlug: 'intermediate_3x', types: ALL_TYPES, levels: [], catalog, picks: ['knee_push_up'] }
    const untested = levelsForSelection({ ...base, testLevel: (chain) => (chain === 'squat' ? 3 : chain === 'plank' ? 3 : null) })
    expect(untested.some((l) => l.chain === 'push')).toBe(false)
    expect(untested.find((l) => l.chain === 'pull')).toEqual({ chain: 'pull', level: 3 })
    const tested = levelsForSelection({ ...base, testLevel: (chain) => (chain === 'push' ? 5 : 3) })
    expect(tested.find((l) => l.chain === 'push')).toEqual({ chain: 'push', level: 5 })
  })

  it.each([
    [{ types: ['push', 'pull'], picks: ['knee_push_up'] }, []],
    [{ types: ['push', 'pull'], picks: ['push_up'] }, ['push-ups']],
    [{ types: ['push', 'squat', 'plank'], picks: ['knee_push_up'] }, ['squats', 'plank']],
    [{ types: ['plank'], picks: [] }, ['plank']],
  ] as const)('retestTests(%o) → %o', (selection, tests) => {
    expect(retestTests({ types: [...selection.types], picks: [...selection.picks] }, catalog)).toEqual(tests)
  })
})
