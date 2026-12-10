// Parses the catalog insert statements in supabase/seed.sql into a Catalog.
// Pure (no fs), so both scripts/generate-catalog.ts and the catalog test use it.
// It handles only the SQL forms the seed uses: `insert into t (cols) values (...), ...;`
// with `--` comments, '...' strings ('' escapes), null, true/false and integers.
// Anything else throws, so a new form in the seed fails loudly.

import type {
  Catalog,
  Category,
  Equipment,
  Exercise,
  Measure,
  PlacementRule,
  PlacementTest,
  Program,
  ProgramDay,
  ProgramLevel,
  ProgramSlot,
} from './types.ts'

type SqlValue = string | number | boolean | null
type Row = Record<string, SqlValue>

const TABLES = ['exercises', 'programs', 'program_days', 'program_slots', 'placement_rules'] as const
type TableName = (typeof TABLES)[number]

/** Removes `--` comments that are outside string literals. */
function stripComments(sql: string): string {
  let out = ''
  let inString = false
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    if (inString) {
      out += ch
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          out += "'"
          i++
        } else {
          inString = false
        }
      }
    } else if (ch === "'") {
      inString = true
      out += ch
    } else if (ch === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++
      out += '\n'
    } else {
      out += ch
    }
  }
  return out
}

/** Splits on `;` outside string literals. */
function splitStatements(sql: string): string[] {
  const statements: string[] = []
  let current = ''
  let inString = false
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]
    if (ch === "'") {
      if (inString && sql[i + 1] === "'") {
        current += "''"
        i++
        continue
      }
      inString = !inString
    }
    if (ch === ';' && !inString) {
      if (current.trim()) statements.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  if (current.trim()) throw new Error(`Unterminated statement: ${current.trim().slice(0, 60)}`)
  return statements
}

/** Parses `(v, v, ...), (v, ...)` into rows of values. */
function parseTuples(text: string): SqlValue[][] {
  const tuples: SqlValue[][] = []
  let i = 0
  const skipSpace = () => {
    while (i < text.length && /\s/.test(text[i] ?? '')) i++
  }
  const fail = (msg: string): never => {
    throw new Error(`${msg} at: ${text.slice(i, i + 40)}`)
  }

  const parseValue = (): SqlValue => {
    skipSpace()
    if (text[i] === "'") {
      i++
      let s = ''
      for (;;) {
        if (i >= text.length) fail('Unterminated string')
        const ch = text[i]
        if (ch === "'") {
          if (text[i + 1] === "'") {
            s += "'"
            i += 2
            continue
          }
          i++
          return s
        }
        s += ch
        i++
      }
    }
    const match = /^(null|true|false|-?\d+)/i.exec(text.slice(i))
    if (!match) return fail('Unsupported value')
    const token = match[1] ?? ''
    i += token.length
    const lower = token.toLowerCase()
    if (lower === 'null') return null
    if (lower === 'true') return true
    if (lower === 'false') return false
    return Number(token)
  }

  for (;;) {
    skipSpace()
    if (text[i] !== '(') fail('Expected (')
    i++
    const tuple: SqlValue[] = []
    for (;;) {
      tuple.push(parseValue())
      skipSpace()
      if (text[i] === ',') {
        i++
        continue
      }
      if (text[i] === ')') {
        i++
        break
      }
      fail('Expected , or )')
    }
    tuples.push(tuple)
    skipSpace()
    if (i >= text.length) break
    if (text[i] !== ',') fail('Expected , between rows')
    i++
  }
  return tuples
}

function parseInsert(statement: string): { table: string; rows: Row[] } {
  const match = /^insert\s+into\s+(\w+)\s*\(([^)]*)\)\s*values\s*([\s\S]*)$/i.exec(statement)
  if (!match) throw new Error(`Unsupported statement: ${statement.slice(0, 60)}`)
  const [, table = '', columnList = '', values = ''] = match
  const columns = columnList.split(',').map((c) => c.trim())
  const rows = parseTuples(values).map((tuple) => {
    if (tuple.length !== columns.length) {
      throw new Error(`${table}: row has ${tuple.length} values for ${columns.length} columns`)
    }
    const row: Row = {}
    columns.forEach((col, idx) => {
      row[col] = tuple[idx] ?? null
    })
    return row
  })
  return { table, rows }
}

function str(row: Row, col: string): string {
  const v = row[col]
  if (typeof v !== 'string') throw new Error(`Expected text in ${col}, got ${String(v)}`)
  return v
}
function strOrNull(row: Row, col: string): string | null {
  return row[col] === null ? null : str(row, col)
}
function int(row: Row, col: string): number {
  const v = row[col]
  if (typeof v !== 'number') throw new Error(`Expected integer in ${col}, got ${String(v)}`)
  return v
}
function intOrNull(row: Row, col: string): number | null {
  return row[col] === null ? null : int(row, col)
}
function bool(row: Row, col: string): boolean {
  const v = row[col]
  if (typeof v !== 'boolean') throw new Error(`Expected boolean in ${col}, got ${String(v)}`)
  return v
}
function oneOf<T extends string>(row: Row, col: string, allowed: readonly T[]): T {
  const v = str(row, col)
  const found = allowed.find((a) => a === v)
  if (found === undefined) throw new Error(`Unexpected ${col}: ${v}`)
  return found
}

const CATEGORIES: readonly Category[] = ['push', 'legs', 'pull', 'core', 'cardio']
const MEASURES: readonly Measure[] = ['reps', 'seconds']
const LEVELS: readonly ProgramLevel[] = ['beginner', 'intermediate', 'advanced']
const TESTS: readonly PlacementTest[] = ['push_ups_max', 'squats_60s', 'plank_sec']
const EQUIPMENT: readonly Equipment[] = ['pull_up_bar']

export function parseSeed(sql: string): Catalog {
  const byTable: Record<TableName, Row[]> = {
    exercises: [],
    programs: [],
    program_days: [],
    program_slots: [],
    placement_rules: [],
  }
  for (const statement of splitStatements(stripComments(sql))) {
    const { table, rows } = parseInsert(statement)
    const known = TABLES.find((t) => t === table)
    if (!known) throw new Error(`Unknown table: ${table}`)
    byTable[known].push(...rows)
  }

  const exercises: Exercise[] = byTable.exercises.map((r) => ({
    slug: str(r, 'slug'),
    name: str(r, 'name'),
    chain: str(r, 'chain'),
    level: int(r, 'level'),
    category: oneOf(r, 'category', CATEGORIES),
    measure: oneOf(r, 'measure', MEASURES),
    perSide: bool(r, 'per_side'),
    cues: strOrNull(r, 'cues'),
    // An insert without the column means no equipment (the column defaults to null).
    equipment: r['equipment'] === undefined || r['equipment'] === null ? null : oneOf(r, 'equipment', EQUIPMENT),
  }))
  const programs: Program[] = byTable.programs.map((r) => ({
    slug: str(r, 'slug'),
    name: str(r, 'name'),
    level: oneOf(r, 'level', LEVELS),
    daysPerWeek: int(r, 'days_per_week'),
    estMinutes: int(r, 'est_minutes'),
    description: strOrNull(r, 'description'),
  }))
  const programDays: ProgramDay[] = byTable.program_days.map((r) => ({
    programSlug: str(r, 'program_slug'),
    dayCode: str(r, 'day_code'),
    name: str(r, 'name'),
  }))
  const programSlots: ProgramSlot[] = byTable.program_slots.map((r) => ({
    programSlug: str(r, 'program_slug'),
    dayCode: str(r, 'day_code'),
    position: int(r, 'position'),
    chain: str(r, 'chain'),
    defaultLevel: int(r, 'default_level'),
    sets: int(r, 'sets'),
    targetMin: int(r, 'target_min'),
    targetMax: int(r, 'target_max'),
    restSec: int(r, 'rest_sec'),
    isFinisher: bool(r, 'is_finisher'),
  }))
  const placementRules: PlacementRule[] = byTable.placement_rules.map((r) => ({
    test: oneOf(r, 'test', TESTS),
    chain: str(r, 'chain'),
    minResult: int(r, 'min_result'),
    maxResult: intOrNull(r, 'max_result'),
    startLevel: int(r, 'start_level'),
  }))

  return { exercises, programs, programDays, programSlots, placementRules }
}
