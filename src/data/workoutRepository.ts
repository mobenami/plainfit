// Workouts on this device: start a session, log sets, rate, "Too hard / pain",
// end it and apply progression. Each multi-row write is one transaction.

import { catalog, exerciseAt, exerciseBySlug } from './catalog'
import type { PlacementTest } from './catalog/types'
import {
  db as defaultDb,
  type ExerciseTestResultRow,
  type PlacementResultRow,
  type PlainFitDb,
  type SetRow,
  type UserChainLevelRow,
  type WorkoutSessionRow,
} from './db'
import {
  endOfSessionChanges,
  isBreak,
  isDeloadWeek,
  planSession,
  programWeek,
  type LastPickedSession,
  type LastSlotSession,
  type PlanInput,
} from '../domain/progression'
import {
  adaptedDaySlots,
  availablePicks,
  isPickedPosition,
  pickedExerciseAt,
  PLACEMENT_STEPS,
  slotFor,
  workoutTypes,
} from '../domain/exerciseTypes'
import { placementLevel } from '../domain/placement'
import { equipmentIn, fullSelectionIn, RESULT_FOR_STEP } from './exerciseTypesRepository'
import { availableTopLevel, historySince, shownExercise } from '../domain/equipment'
import { currentStep, nextDayCode, type LevelChange, type Rating } from '../domain/workout'

export interface SessionWithSets {
  session: WorkoutSessionRow
  sets: SetRow[]
}

const PLACEMENT_FIELD: Record<
  PlacementTest,
  keyof Omit<PlacementResultRow, 'id' | 'takenAt' | 'retest' | 'addedType'>
> = {
  push_ups_max: 'pushUpsMax',
  squats_60s: 'squats60s',
  plank_sec: 'plankSec',
}

/**
 * The placement result behind a chain's level: the test that set it (same
 * timestamp as the chain's history start, `since`), while the level is still
 * that test's placement level. A retest
 * that left the chain alone doesn't take over its basis (retest spec AC11).
 */
function placementValueFor(
  level: UserChainLevelRow,
  since: string,
  placements: PlacementResultRow[],
): number | null {
  const placement = placements.find((p) => p.takenAt === since)
  if (!placement) return null
  if (placementLevel(level.chain, placement, catalog.placementRules) !== level.level) return null
  const rule = catalog.placementRules.find((r) => r.chain === level.chain)
  return rule ? placement[PLACEMENT_FIELD[rule.test]] : null
}

/**
 * The slot's last session in its counting history: same program, day and
 * position, an ended session that didn't skip the slot, sets at the chain's
 * current exercise logged since `levelSince` (when the chain's level last
 * changed). `sessionsFrom`, when set, is an equipment change that restarted
 * the chain (pull-up bar spec AC13): a session that started before it is
 * left out whole, so a toggle during a workout never leaves part of it.
 */
function lastSlotSession(
  ended: WorkoutSessionRow[],
  setsBySession: Map<string, SetRow[]>,
  position: number,
  exerciseSlug: string,
  levelSince: string,
  sessionsFrom: string | null,
): LastSlotSession | null {
  for (const session of ended) {
    if (session.skipped.includes(position)) continue
    if (sessionsFrom !== null && session.startedAt < sessionsFrom) continue
    const sets = (setsBySession.get(session.id) ?? [])
      .filter(
        (s) =>
          s.slotPosition === position && s.exerciseSlug === exerciseSlug && s.createdAt >= levelSince,
      )
      .toSorted((a, b) => a.setNumber - b.setNumber)
    const first = sets[0]
    if (!first) continue
    const entry = session.plan.find((e) => e.position === position)
    if (!entry) continue
    return {
      target: first.target,
      results: sets.map((s) => s.result),
      rating: first.rating,
      baseSets: entry.baseSets,
      tooHard: session.levelChanges.some((c) => c.kind === 'too-hard' && c.position === position),
      // A plan from before the bar assumed none (as endOfSessionChanges does).
      topLevel: entry.topLevel ?? availableTopLevel(catalog, entry.chain, []),
    }
  }
  return null
}

/**
 * A picked slot's last session (choose individual exercises spec AC16, AC19):
 * same program, day and position (the position names the exercise), with no
 * level cutoff. A "Too hard / pain" skip counts as that session, whatever was
 * logged before it.
 */
function lastPickedSession(
  ended: WorkoutSessionRow[],
  setsBySession: Map<string, SetRow[]>,
  position: number,
): LastPickedSession | null {
  for (const session of ended) {
    const entry = session.plan.find((e) => e.position === position)
    if (!entry) continue
    if (session.skipped.includes(position)) {
      return { target: entry.target, results: [], rating: null, skipped: true }
    }
    const sets = (setsBySession.get(session.id) ?? [])
      .filter((s) => s.slotPosition === position)
      .toSorted((a, b) => a.setNumber - b.setNumber)
    const first = sets[0]
    if (!first) continue
    return { target: first.target, results: sets.map((s) => s.result), rating: first.rating, skipped: false }
  }
  return null
}

/**
 * AC17: the latest test of a picked exercise. A placement exercise uses its
 * placement test (any test row, newest first); any other its exercise test.
 */
function testValueFor(
  slug: string,
  placements: PlacementResultRow[],
  exerciseTests: ExerciseTestResultRow[],
): number | null {
  const step = PLACEMENT_STEPS.find((s) => s.exercise === slug)
  if (step) {
    const field = RESULT_FOR_STEP[step.step]
    const row = placements.filter((p) => p[field] !== null).toSorted((a, b) => b.takenAt.localeCompare(a.takenAt))[0]
    return row?.[field] ?? null
  }
  const row = exerciseTests
    .filter((t) => t.exerciseSlug === slug)
    .toSorted((a, b) => b.takenAt.localeCompare(a.takenAt))[0]
  return row?.result ?? null
}

function planIndex(plan: WorkoutSessionRow['plan'], position: number): number {
  return plan.findIndex((e) => e.position === position)
}

async function activeSession(database: PlainFitDb): Promise<WorkoutSessionRow | undefined> {
  return database.workoutSessions.where('status').equals('active').first()
}

/** Newest first. */
function byEndedDesc(a: WorkoutSessionRow, b: WorkoutSessionRow): number {
  return (b.endedAt ?? '').localeCompare(a.endedAt ?? '')
}

/**
 * When the user last trained: the end of the newest ended session with at
 * least one logged set. A session kept only for a "Too hard / pain" change
 * (no sets) doesn't count, so it can't hide a break (AC37).
 */
async function lastTrainedAt(database: PlainFitDb): Promise<Date | null> {
  const ended = await database.workoutSessions.orderBy('endedAt').reverse().toArray()
  for (const session of ended) {
    if (!session.endedAt) continue
    if ((await database.sets.where('sessionId').equals(session.id).count()) > 0) {
      return new Date(session.endedAt)
    }
  }
  return null
}

/**
 * Starts the next workout and fixes its plan (AC2, AC30-AC40). With a workout
 * already in progress it returns that one instead (no second session).
 */
export async function startSession(now: Date, database: PlainFitDb = defaultDb): Promise<string> {
  return database.transaction(
    'rw',
    [
      database.userPrograms,
      database.userChainLevels,
      database.placementResults,
      database.workoutSessions,
      database.sets,
      database.userExerciseTypes,
      database.exerciseTestResults,
    ],
    async () => {
      const existing = await activeSession(database)
      if (existing) return existing.id
      const program = await database.userPrograms.toCollection().first()
      if (!program) throw new Error('No program to start a workout from')
      const placements = await database.placementResults.toArray()
      const levels = await database.userChainLevels.toArray()
      const ended = (await database.workoutSessions.where('status').equals('ended').toArray()).toSorted(
        byEndedDesc,
      )
      const sameDay = ended.filter(
        (s) => s.programSlug === program.programSlug && s.dayCode === program.nextDayCode,
      )
      const sets = await database.sets.where('sessionId').anyOf(sameDay.map((s) => s.id)).toArray()
      const setsBySession = new Map<string, SetRow[]>()
      for (const set of sets) {
        setsBySession.set(set.sessionId, [...(setsBySession.get(set.sessionId) ?? []), set])
      }

      // The day as adapted to the selection, in workout order (exercise types spec AC13),
      // with a slot per available pick (choose individual exercises spec AC12).
      const selection = await fullSelectionIn(database)
      // The exercise each slot shows with the user's equipment (pull-up bar spec AC12).
      const { equipment, equipmentChangedAt } = await equipmentIn(database)
      const exerciseTests = await database.exerciseTestResults.toArray()
      const types = workoutTypes(selection, equipment, catalog)
      const picks = availablePicks(selection.picks, equipment, catalog)
      const slots = adaptedDaySlots(program.programSlug, program.nextDayCode, types, catalog, picks).map((slot): PlanInput => {
        if (isPickedPosition(slot.position)) {
          const exerciseSlug = pickedExerciseAt(slot.position, catalog).slug
          return {
            slot,
            picked: {
              exerciseSlug,
              testValue: testValueFor(exerciseSlug, placements, exerciseTests),
              last: lastPickedSession(sameDay, setsBySession, slot.position),
            },
          }
        }
        const levelRow = levels.find((l) => l.chain === slot.chain)
        if (!levelRow) throw new Error(`No level for chain ${slot.chain}`)
        const exercise = shownExercise(catalog, slot.chain, levelRow.level, equipment)
        const since = historySince(catalog, slot.chain, levelRow.level, levelRow.updatedAt, equipmentChangedAt)
        // An equipment cutoff drops whole sessions; a level change keeps the
        // sets logged after it in the same session ("Too hard / pain", AC34).
        const sessionsFrom = since === levelRow.updatedAt ? null : since
        return {
          slot,
          level: levelRow.level,
          placementValue: placementValueFor(levelRow, since, placements),
          last: lastSlotSession(sameDay, setsBySession, slot.position, exercise.slug, levelRow.updatedAt, sessionsFrom),
        }
      })
      const lastTrained = await lastTrainedAt(database)
      const plan = planSession(
        slots,
        {
          onBreak: isBreak(lastTrained, now),
          deload: isDeloadWeek(programWeek(new Date(program.startedAt), now)),
          equipment,
        },
        catalog,
      )
      const id = crypto.randomUUID()
      await database.workoutSessions.add({
        id,
        programSlug: program.programSlug,
        dayCode: program.nextDayCode,
        status: 'active',
        startedAt: now.toISOString(),
        endedAt: null,
        plan,
        skipped: [],
        levelChanges: [],
      })
      return id
    },
  )
}

/** The workout in progress with its logged sets, or null. */
export async function getActiveSession(
  database: PlainFitDb = defaultDb,
): Promise<SessionWithSets | null> {
  return database.transaction('r', [database.workoutSessions, database.sets], async () => {
    const session = await activeSession(database)
    if (!session) return null
    const sets = await database.sets.where('sessionId').equals(session.id).toArray()
    return { session, sets }
  })
}

/** The most recently ended workout with its sets, or null. */
export async function getLatestEndedSession(
  database: PlainFitDb = defaultDb,
): Promise<SessionWithSets | null> {
  return database.transaction('r', [database.workoutSessions, database.sets], async () => {
    const session = await database.workoutSessions.orderBy('endedAt').last()
    if (!session) return null
    const sets = await database.sets.where('sessionId').equals(session.id).toArray()
    return { session, sets }
  })
}

async function requireActive(database: PlainFitDb, sessionId: string): Promise<WorkoutSessionRow> {
  const session = await database.workoutSessions.get(sessionId)
  if (!session || session.status !== 'active') throw new Error('No workout in progress with that id')
  return session
}

/**
 * Saves one set (AC21). Idempotent: logging a set that already exists does
 * nothing, so a double tap can't write it twice. A set that isn't the next
 * one to log is refused.
 */
export async function logSet(
  input: { sessionId: string; position: number; setNumber: number; result: number },
  now: Date,
  database: PlainFitDb = defaultDb,
): Promise<void> {
  await database.transaction('rw', [database.workoutSessions, database.sets], async () => {
    const session = await requireActive(database, input.sessionId)
    const sets = await database.sets.where('sessionId').equals(session.id).toArray()
    const already = sets.some(
      (s) => s.slotPosition === input.position && s.setNumber === input.setNumber,
    )
    if (already) return
    const step = currentStep(session.plan, sets, session.skipped)
    if (step.kind !== 'set' || step.position !== input.position || step.setNumber !== input.setNumber) {
      throw new Error('That set is not the next one to log')
    }
    const entry = session.plan.find((e) => e.position === input.position)
    if (!entry) throw new Error(`No plan entry at position ${input.position}`)
    await database.sets.add({
      id: crypto.randomUUID(),
      sessionId: session.id,
      slotPosition: input.position,
      exerciseSlug: entry.exerciseSlug,
      setNumber: input.setNumber,
      target: entry.target,
      result: input.result,
      rating: null,
      createdAt: now.toISOString(),
    })
  })
}

/** Writes the exercise's rating onto all of its sets in this session (AC13). */
export async function rateExercise(
  input: { sessionId: string; position: number; rating: Rating },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  await database.transaction('rw', [database.workoutSessions, database.sets], async () => {
    const session = await requireActive(database, input.sessionId)
    await database.sets
      .where('sessionId')
      .equals(session.id)
      .filter((s) => s.slotPosition === input.position)
      .modify({ rating: input.rating })
  })
}

/**
 * "Too hard / pain" above level 1 (AC18): lowers the chain one level now and
 * switches the slot to the easier variant at target_min. Idempotent: if the
 * slot is no longer on `fromSlug`, a repeated tap changes nothing.
 */
export async function switchToEasier(
  input: { sessionId: string; position: number; fromSlug: string },
  now: Date,
  database: PlainFitDb = defaultDb,
): Promise<void> {
  await database.transaction(
    'rw',
    [database.workoutSessions, database.userChainLevels],
    async () => {
      const session = await requireActive(database, input.sessionId)
      const entry = session.plan.find((e) => e.position === input.position)
      if (!entry) throw new Error(`No plan entry at position ${input.position}`)
      // A picked exercise never switches or changes a level (choose individual exercises spec AC19).
      if (isPickedPosition(input.position)) throw new Error('A picked exercise has no easier variant')
      if (entry.exerciseSlug !== input.fromSlug) return
      const current = exerciseBySlug(entry.exerciseSlug)
      if (current.level <= 1) throw new Error('Already at the easiest variant')
      const easier = exerciseAt(current.chain, current.level - 1)
      // An added slot is rebuilt from its position (exercise types spec AC21).
      const slot = slotFor(session.programSlug, session.dayCode, input.position, catalog)
      await database.userChainLevels.put({
        chain: current.chain,
        level: easier.level,
        updatedAt: now.toISOString(),
      })
      const change: LevelChange = {
        kind: 'too-hard',
        position: input.position,
        chain: current.chain,
        fromSlug: current.slug,
        toSlug: easier.slug,
      }
      await database.workoutSessions.update(session.id, {
        plan: session.plan.map((e) =>
          e.position === input.position
            ? { ...e, exerciseSlug: easier.slug, target: slot.targetMin, baseSets: slot.sets }
            : e,
        ),
        levelChanges: [...session.levelChanges, change],
      })
    },
  )
}

/** "Too hard / pain" at level 1 (AC18): skips the rest of the slot. */
export async function skipExercise(
  input: { sessionId: string; position: number },
  database: PlainFitDb = defaultDb,
): Promise<void> {
  await database.transaction('rw', [database.workoutSessions], async () => {
    const session = await requireActive(database, input.sessionId)
    if (session.skipped.includes(input.position)) return
    await database.workoutSessions.update(session.id, {
      skipped: [...session.skipped, input.position],
    })
  })
}

export type EndResult = 'ended' | 'deleted'

/**
 * Ends a workout (AC23). With no set logged the session is deleted and
 * nothing else changes, unless "Too hard / pain" changed a level in it: then
 * it is kept as an ended session with no sets, so the change stays on record
 * and shows on the summary, and the next workout stays the same. Otherwise progression is applied (AC32, AC33), the
 * next day flips (AC25) and the changes are kept for the summary (AC27).
 * Ending an already-ended session changes nothing.
 */
export async function endSession(
  sessionId: string,
  now: Date,
  database: PlainFitDb = defaultDb,
): Promise<EndResult> {
  return database.transaction(
    'rw',
    [database.workoutSessions, database.sets, database.userChainLevels, database.userPrograms],
    async () => {
      const session = await database.workoutSessions.get(sessionId)
      if (!session) return 'deleted'
      if (session.status === 'ended') return 'ended'
      const sets = await database.sets.where('sessionId').equals(session.id).toArray()
      if (sets.length === 0) {
        // A picked skip is kept like a too-hard switch, so the next session
        // starts lighter (choose individual exercises plan, decision 3).
        if (session.levelChanges.length === 0 && !session.skipped.some(isPickedPosition)) {
          await database.workoutSessions.delete(session.id)
          return 'deleted'
        }
        await database.workoutSessions.update(session.id, {
          status: 'ended',
          endedAt: now.toISOString(),
        })
        return 'ended'
      }
      const result = endOfSessionChanges(
        {
          plan: session.plan,
          // Each planned slot, catalog or added, independent of the current selection (AC21).
          slots: session.plan.map((e) => slotFor(session.programSlug, session.dayCode, e.position, catalog)),
          sets,
          skipped: session.skipped,
          recorded: session.levelChanges,
        },
        catalog,
      )
      const at = now.toISOString()
      for (const { chain, level } of result.levels) {
        await database.userChainLevels.put({ chain, level, updatedAt: at })
      }
      const program = await database.userPrograms.toCollection().first()
      if (!program) throw new Error('No program for the workout')
      await database.userPrograms.update(program.id, { nextDayCode: nextDayCode(session.dayCode) })
      await database.workoutSessions.update(session.id, {
        status: 'ended',
        endedAt: at,
        // In workout (plan) order (exercise types plan, decision 3).
        levelChanges: [...session.levelChanges, ...result.changes].toSorted(
          (a, b) => planIndex(session.plan, a.position) - planIndex(session.plan, b.position),
        ),
      })
      return 'ended'
    },
  )
}

const END_TABLES = (database: PlainFitDb) => [
  database.workoutSessions,
  database.sets,
  database.userChainLevels,
  database.userPrograms,
]

/** "Finish workout": rates the last exercise and ends the workout in one transaction. */
export async function rateAndEnd(
  input: { sessionId: string; position: number; rating: Rating },
  now: Date,
  database: PlainFitDb = defaultDb,
): Promise<EndResult> {
  return database.transaction('rw', END_TABLES(database), async () => {
    await rateExercise(input, database)
    return endSession(input.sessionId, now, database)
  })
}

/** "Skip exercise" on the last exercise: skips it and ends the workout in one transaction. */
export async function skipAndEnd(
  input: { sessionId: string; position: number },
  now: Date,
  database: PlainFitDb = defaultDb,
): Promise<EndResult> {
  return database.transaction('rw', END_TABLES(database), async () => {
    await skipExercise(input, database)
    return endSession(input.sessionId, now, database)
  })
}

export interface HomeStatus {
  inProgress: boolean
  /** AC38: this week is a deload week. */
  deload: boolean
  /** AC37: the last workout ended 7 or more days ago. */
  welcomeBack: boolean
}

export async function getHomeStatus(
  now: Date,
  database: PlainFitDb = defaultDb,
): Promise<HomeStatus> {
  return database.transaction(
    'r',
    [database.workoutSessions, database.sets, database.userPrograms],
    async () => {
      const inProgress = (await activeSession(database)) !== undefined
      const program = await database.userPrograms.toCollection().first()
      return {
        inProgress,
        deload: program ? isDeloadWeek(programWeek(new Date(program.startedAt), now)) : false,
        welcomeBack: isBreak(await lastTrainedAt(database), now),
      }
    },
  )
}
