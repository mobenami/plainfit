import { describe, expect, it } from 'vitest'
import { parseSeed } from './parseSeed'

const exerciseCols = '(slug, name, chain, level, category, measure, per_side, cues)'

describe('parseSeed', () => {
  it('parses strings with escaped quotes, booleans, null and integers', () => {
    const sql = `insert into exercises ${exerciseCols} values
      ('a', 'Don''t stop', 'push', 1, 'push', 'reps', true, null);`
    expect(parseSeed(sql).exercises).toEqual([
      {
        slug: 'a',
        name: "Don't stop",
        chain: 'push',
        level: 1,
        category: 'push',
        measure: 'reps',
        perSide: true,
        cues: null,
        equipment: null,
      },
    ])
  })

  // Pull-up bar spec AC3.
  it('reads the equipment column when an insert has it, and null when it does not', () => {
    const sql = `insert into exercises ${exerciseCols} values ('a', 'A', 'pull', 1, 'pull', 'reps', false, null);
      insert into exercises (slug, name, chain, level, category, measure, per_side, cues, equipment) values
        ('b', 'B', 'pull', 2, 'pull', 'reps', false, null, 'pull_up_bar'),
        ('c', 'C', 'pull', 3, 'pull', 'reps', false, null, null);`
    expect(parseSeed(sql).exercises.map((e) => e.equipment)).toEqual([null, 'pull_up_bar', null])
  })

  it('throws on unknown equipment', () => {
    const sql = `insert into exercises (slug, name, chain, level, category, measure, per_side, cues, equipment) values
      ('b', 'B', 'pull', 2, 'pull', 'reps', false, null, 'rings');`
    expect(() => parseSeed(sql)).toThrow('Unexpected equipment: rings')
  })

  it('ignores comments between rows and statements, and keeps -- inside strings', () => {
    const sql = `-- header
      insert into exercises ${exerciseCols} values
      -- a comment
      ('a', 'A', 'push', 1, 'push', 'reps', false, 'go -- now; ok'), -- trailing
      ('b', 'B', 'push', 2, 'push', 'reps', false, 'x');`
    const { exercises } = parseSeed(sql)
    expect(exercises.map((e) => e.slug)).toEqual(['a', 'b'])
    expect(exercises[0]?.cues).toBe('go -- now; ok')
  })

  it('parses several tables and maps columns to camelCase', () => {
    const sql = `
      insert into programs (slug, name, level, days_per_week, est_minutes, description) values
        ('p', 'P', 'beginner', 3, 20, 'd');
      insert into program_days (program_slug, day_code, name) values ('p', 'A', 'Day A'), ('p', 'B', 'Day B');
      insert into placement_rules (test, chain, min_result, max_result, start_level) values
        ('plank_sec', 'plank', 90, null, 4);`
    const catalog = parseSeed(sql)
    expect(catalog.programs[0]).toEqual({
      slug: 'p',
      name: 'P',
      level: 'beginner',
      daysPerWeek: 3,
      estMinutes: 20,
      description: 'd',
    })
    expect(catalog.programDays).toHaveLength(2)
    expect(catalog.placementRules[0]).toEqual({
      test: 'plank_sec',
      chain: 'plank',
      minResult: 90,
      maxResult: null,
      startLevel: 4,
    })
  })

  it.each([
    ['an unknown table', `insert into users (id) values (1);`],
    ['an unsupported statement', `update exercises set level = 2;`],
    ['a row with the wrong number of values', `insert into program_days (program_slug, day_code, name) values ('p', 'A');`],
    ['an unsupported value', `insert into program_days (program_slug, day_code, name) values ('p', 'A', now());`],
    ['an unterminated statement', `insert into program_days (program_slug, day_code, name) values ('p', 'A', 'x')`],
    ['a value outside an enum', `insert into programs (slug, name, level, days_per_week, est_minutes, description) values ('p', 'P', 'expert', 3, 20, null);`],
    ['a wrong type', `insert into program_days (program_slug, day_code, name) values ('p', 1, 'x');`],
  ])('throws on %s', (_name, sql) => {
    expect(() => parseSeed(sql)).toThrow()
  })
})
