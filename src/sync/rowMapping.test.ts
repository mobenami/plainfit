import { describe, expect, it } from 'vitest'
import type { SyncRecord } from '../data/syncRepository'
import { cursorFilter, fromServer, normalizeTime, toServer } from './rowMapping'

const USER = 'u1'
const T = '2026-12-01T08:00:00.000Z'

describe('normalizeTime', () => {
  it.each([
    ['2026-12-01T08:00:00+00:00', '2026-12-01T08:00:00.000Z'],
    ['2026-12-01T08:00:00.123456+00:00', '2026-12-01T08:00:00.123Z'],
    ['2026-12-01T10:00:00.5+02:00', '2026-12-01T08:00:00.500Z'],
    ['2026-12-01T08:00:00.000Z', '2026-12-01T08:00:00.000Z'],
  ])('%s → %s', (value, expected) => {
    expect(normalizeTime(value)).toBe(expected)
  })

  it('rejects a value that is not a time', () => {
    expect(() => normalizeTime('soon')).toThrow()
  })
})

// Each local record, the row toServer writes, and the row the server returns for it.
const cases: { name: string; record: SyncRecord; written: Record<string, unknown>; returned: Record<string, unknown> }[] = [
  {
    name: 'placement result (retest)',
    record: {
      table: 'placementResults', key: 'p1', modifiedAt: T,
      row: { id: 'p1', pushUpsMax: 14, squats60s: 18, plankSec: 30, takenAt: T,
        retest: { previous: { pushUpsMax: 3, squats60s: 15, plankSec: 25 }, fromProgramSlug: 'beginner_3x', toProgramSlug: 'beginner_3x', raised: [] } },
    },
    written: { user_id: USER, modified_at: T, deleted: false, id: 'p1', push_ups_max: 14, squats_60s: 18, plank_sec: 30, taken_at: T,
      added_type: false, retest: { previous: { pushUpsMax: 3, squats60s: 15, plankSec: 25 }, fromProgramSlug: 'beginner_3x', toProgramSlug: 'beginner_3x', raised: [] } },
    returned: { taken_at: '2026-12-01T08:00:00+00:00', modified_at: '2026-12-01T08:00:00+00:00' },
  },
  {
    name: 'placement result (onboarding, no retest)',
    record: { table: 'placementResults', key: 'p0', modifiedAt: T, row: { id: 'p0', pushUpsMax: 3, squats60s: 15, plankSec: 25, takenAt: T } },
    written: { user_id: USER, modified_at: T, deleted: false, id: 'p0', push_ups_max: 3, squats_60s: 15, plank_sec: 25, taken_at: T, retest: null,
      added_type: false },
    returned: {},
  },
  {
    // Exercise types spec AC3, AC17: a test covering only push-ups, for a type added later.
    name: 'placement result (added type, one test)',
    record: {
      table: 'placementResults', key: 'p2', modifiedAt: T,
      row: { id: 'p2', pushUpsMax: 12, squats60s: null, plankSec: null, takenAt: T, addedType: true },
    },
    written: { user_id: USER, modified_at: T, deleted: false, id: 'p2', push_ups_max: 12, squats_60s: null, plank_sec: null, taken_at: T,
      retest: null, added_type: true },
    returned: {},
  },
  {
    // Choose individual exercises spec AC8: one exercise test result.
    name: 'exercise test result',
    record: {
      table: 'exerciseTestResults', key: 'e1', modifiedAt: T,
      row: { id: 'e1', exerciseSlug: 'knee_push_up', result: 20, takenAt: T },
    },
    written: { user_id: USER, modified_at: T, deleted: false, id: 'e1', exercise_slug: 'knee_push_up', result: 20, taken_at: T },
    returned: { taken_at: '2026-12-01T08:00:00+00:00' },
  },
  {
    // Choose individual exercises spec AC7: the picks travel with the selection.
    name: 'exercise types selection with picks',
    record: {
      table: 'userExerciseTypes', key: 'selection', modifiedAt: T,
      row: { types: ['push', 'pull'], equipment: [], equipmentChangedAt: null, picks: ['knee_push_up', 'superman'] },
    },
    written: { user_id: USER, modified_at: T, deleted: false, types: ['push', 'pull'], equipment: [], equipment_changed_at: null,
      picks: ['knee_push_up', 'superman'] },
    returned: {},
  },
  {
    name: 'exercise types selection',
    record: {
      table: 'userExerciseTypes', key: 'selection', modifiedAt: T,
      row: { types: ['squat', 'pull', 'finishers'], equipment: [], equipmentChangedAt: null, picks: [] },
    },
    written: { user_id: USER, modified_at: T, deleted: false, types: ['squat', 'pull', 'finishers'], equipment: [], equipment_changed_at: null, picks: [] },
    returned: {},
  },
  {
    name: 'exercise types selection with a pull-up bar (pull-up bar spec AC17)',
    record: {
      table: 'userExerciseTypes', key: 'selection', modifiedAt: T,
      row: { types: ['pull'], equipment: ['pull_up_bar'], equipmentChangedAt: T, picks: [] },
    },
    written: { user_id: USER, modified_at: T, deleted: false, types: ['pull'], equipment: ['pull_up_bar'], equipment_changed_at: T, picks: [] },
    returned: { equipment_changed_at: '2026-12-01T08:00:00.000000+00:00' },
  },
  {
    name: 'language choice (Hebrew language support plan)',
    record: { table: 'userLanguage', key: 'language', modifiedAt: T, row: { language: 'he' } },
    written: { user_id: USER, modified_at: T, deleted: false, language: 'he' },
    returned: {},
  },
  {
    name: 'program',
    record: { table: 'userPrograms', key: 'program', modifiedAt: T, row: { programSlug: 'beginner_3x', startedAt: T, nextDayCode: 'B', retestDismissedAt: T } },
    written: { user_id: USER, modified_at: T, deleted: false, program_slug: 'beginner_3x', started_at: T, next_day_code: 'B', retest_dismissed_at: T },
    returned: { retest_dismissed_at: '2026-12-01T08:00:00.000000+00:00' },
  },
  {
    name: 'chain level',
    record: { table: 'userChainLevels', key: 'push', modifiedAt: T, row: { chain: 'push', level: 3, updatedAt: T } },
    written: { user_id: USER, modified_at: T, deleted: false, chain: 'push', level: 3, level_updated_at: T },
    returned: { level_updated_at: '2026-12-01T08:00:00.000001+00:00' },
  },
  {
    name: 'workout in progress',
    record: {
      table: 'workoutSessions', key: 'w1', modifiedAt: T,
      row: { id: 'w1', programSlug: 'beginner_3x', dayCode: 'A', status: 'active', startedAt: T, endedAt: null,
        plan: [{ position: 1, chain: 'squat', exerciseSlug: 'bodyweight-squat', baseSets: 2, sets: 2, target: 9 }], skipped: [], levelChanges: [] },
    },
    written: { user_id: USER, modified_at: T, deleted: false, id: 'w1', program_slug: 'beginner_3x', day_code: 'A', status: 'active',
      started_at: T, ended_at: null, plan: [{ position: 1, chain: 'squat', exerciseSlug: 'bodyweight-squat', baseSets: 2, sets: 2, target: 9 }],
      skipped: [], level_changes: [] },
    returned: { started_at: '2026-12-01T08:00:00+00:00' },
  },
  {
    name: 'unrated set',
    record: {
      table: 'sets', key: 's1', modifiedAt: T,
      row: { id: 's1', sessionId: 'w1', slotPosition: 1, exerciseSlug: 'bodyweight-squat', setNumber: 1, target: 9, result: 9, rating: null, createdAt: T },
    },
    written: { user_id: USER, modified_at: T, deleted: false, id: 's1', session_id: 'w1', slot_position: 1, exercise_slug: 'bodyweight-squat',
      set_number: 1, target: 9, result: 9, rating: null, created_at: T },
    returned: { created_at: '2026-12-01T08:00:00.000+00:00' },
  },
]

describe('toServer and fromServer', () => {
  it.each(cases)('$name: maps to snake_case and back, with times normalized', ({ record, written, returned }) => {
    expect(toServer(record, USER)).toEqual(written)
    const serverRow = { ...written, ...returned, server_updated_at: '2026-12-06T13:13:08.38625+00:00' }
    const { record: back, cursor } = fromServer(record.table, serverRow)
    expect(back).toEqual(record)
    expect(cursor.at).toBe('2026-12-06T13:13:08.38625+00:00') // kept exact for the next page
  })

  it.each([
    // added_type is not null and the upsert sends missing columns as null.
    ['placementResults', 'p1', { id: 'p1', added_type: false }],
    ['userChainLevels', 'push', { chain: 'push' }],
    ['workoutSessions', 'w1', { id: 'w1' }],
    ['sets', 's1', { id: 's1' }],
  ] as const)('a %s tombstone carries only the key', (table, key, keyColumns) => {
    const tombstone = { table, key, modifiedAt: T, row: null } as SyncRecord
    expect(toServer(tombstone, USER)).toEqual({ user_id: USER, modified_at: T, deleted: true, ...keyColumns })
    const back = fromServer(table, { ...keyColumns, user_id: USER, modified_at: T, deleted: true, server_updated_at: T })
    expect(back.record).toEqual(tombstone)
  })

  it('never writes a selection tombstone (the selection is never deleted)', () => {
    expect(() => toServer({ table: 'userExerciseTypes', key: 'selection', modifiedAt: T, row: null }, USER)).toThrow()
  })

  it('reads a pulled selection tombstone as a delete, keyed by the selection key', () => {
    const back = fromServer('userExerciseTypes', { user_id: USER, modified_at: T, deleted: true, server_updated_at: T, types: null })
    expect(back.record).toEqual({ table: 'userExerciseTypes', key: 'selection', modifiedAt: T, row: null })
  })

  it.each([
    ['an unknown type', ['pull', 'lunges']],
    ['an empty list', []],
    ['only Finishers', ['finishers']],
    ['not a list', 'pull'],
  ])('rejects a selection with %s', (_name, types) => {
    expect(() => fromServer('userExerciseTypes', { user_id: USER, modified_at: T, deleted: false, server_updated_at: T, types })).toThrow()
  })

  // Pull-up bar spec AC17: a row from before the column, or with it null, has no equipment.
  it.each([
    ['missing', {}],
    ['null', { equipment: null, equipment_changed_at: null }],
  ])('reads equipment %s as none', (_name, extra) => {
    const back = fromServer('userExerciseTypes', { user_id: USER, modified_at: T, deleted: false, server_updated_at: T, types: ['pull'], ...extra })
    expect(back.record.row).toEqual({ types: ['pull'], equipment: [], equipmentChangedAt: null, picks: [] })
  })

  it('stores each pulled equipment id once (the server allows duplicates)', () => {
    const back = fromServer('userExerciseTypes', {
      user_id: USER, modified_at: T, deleted: false, server_updated_at: T, types: ['pull'], equipment: ['pull_up_bar', 'pull_up_bar'],
    })
    expect(back.record.row).toMatchObject({ equipment: ['pull_up_bar'] })
  })

  it.each([
    ['an unknown id', ['rings']],
    ['not a list', 'pull_up_bar'],
  ])('rejects equipment with %s', (_name, equipment) => {
    expect(() =>
      fromServer('userExerciseTypes', { user_id: USER, modified_at: T, deleted: false, server_updated_at: T, types: ['pull'], equipment }),
    ).toThrow('Column equipment has an unexpected shape')
  })

  it('never writes a language tombstone, and reads a pulled one as a delete keyed by the language key', () => {
    expect(() => toServer({ table: 'userLanguage', key: 'language', modifiedAt: T, row: null }, USER)).toThrow()
    const back = fromServer('userLanguage', { user_id: USER, modified_at: T, deleted: true, server_updated_at: T, language: null })
    expect(back.record).toEqual({ table: 'userLanguage', key: 'language', modifiedAt: T, row: null })
  })

  it.each([['fr'], [null], [1]])('rejects a language of %s', (language) => {
    expect(() => fromServer('userLanguage', { user_id: USER, modified_at: T, deleted: false, server_updated_at: T, language })).toThrow()
  })

  it('never writes a program tombstone', () => {
    expect(() => toServer({ table: 'userPrograms', key: 'program', modifiedAt: T, row: null }, USER)).toThrow()
  })
})

describe('cursorFilter', () => {
  it('starts an overlap pull from a server time, never comparing a uuid with an empty key', () => {
    expect(cursorFilter({ at: '2026-12-06T13:11:08.386Z', key: '' }, 'id')).toEqual({
      kind: 'from',
      at: '2026-12-06T13:11:08.386Z',
    })
  })

  it('pages after (server time, key), quoting the values', () => {
    expect(cursorFilter({ at: '2026-12-06T13:13:08.38625+00:00', key: 'abc' }, 'id')).toEqual({
      kind: 'after',
      expression:
        'server_updated_at.gt."2026-12-06T13:13:08.38625+00:00",and(server_updated_at.eq."2026-12-06T13:13:08.38625+00:00",id.gt."abc")',
    })
  })

  it('no cursor: everything', () => {
    expect(cursorFilter(null, 'id')).toBeNull()
  })
})

describe('jsonb shape checks', () => {
  const session = {
    id: 'w1', user_id: USER, program_slug: 'beginner_3x', day_code: 'A', status: 'ended', started_at: T, ended_at: T,
    plan: [{ position: 1, target: 9 }], skipped: [], level_changes: [], modified_at: T, deleted: false, server_updated_at: T,
  }
  it.each([
    ['plan not an array', { plan: { position: 1 } }],
    ['plan item without a target', { plan: [{ position: 1 }] }],
    ['plan item with a non-number topLevel', { plan: [{ position: 1, target: 9, topLevel: '8' }] }],
    ['skipped with a string', { skipped: ['1'] }],
    ['level_changes item without a position', { level_changes: [{}] }],
  ])('rejects a workout with %s', (_name, bad) => {
    expect(() => fromServer('workoutSessions', { ...session, ...bad })).toThrow(/unexpected shape/)
  })

  it('keeps a plan item\'s topLevel (pull-up bar spec AC14)', () => {
    const back = fromServer('workoutSessions', { ...session, plan: [{ position: 1, target: 9, topLevel: 8 }] })
    expect(back.record.row).toMatchObject({ plan: [{ position: 1, target: 9, topLevel: 8 }] })
  })

  it('rejects a malformed retest', () => {
    const row = { id: 'p', push_ups_max: 1, squats_60s: 1, plank_sec: 1, taken_at: T, retest: { previous: 1 },
      modified_at: T, deleted: false, server_updated_at: T }
    expect(() => fromServer('placementResults', row)).toThrow(/unexpected shape/)
  })
})

// Choose individual exercises: picks from before the column, null, repeated or malformed.
describe('picks from the server', () => {
  const selection = (extra: Record<string, unknown>) =>
    fromServer('userExerciseTypes', { user_id: USER, modified_at: T, deleted: false, server_updated_at: T, types: ['pull'], ...extra })

  it.each([
    ['missing', {}, []],
    ['null', { picks: null }, []],
    ['repeated', { picks: ['superman', 'superman'] }, ['superman']],
  ])('reads picks %s', (_name, extra, picks) => {
    expect(selection(extra).record.row).toMatchObject({ picks })
  })

  it.each([['not a list', 'superman'], ['a number', [3]]])('rejects picks that are %s', (_name, picks) => {
    expect(() => selection({ picks })).toThrow()
  })

  it('a deleted exercise test is a tombstone keyed by id', () => {
    expect(toServer({ table: 'exerciseTestResults', key: 'e1', modifiedAt: T, row: null }, USER)).toMatchObject({ id: 'e1', deleted: true })
  })
})
