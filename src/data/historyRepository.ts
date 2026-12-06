// Past workouts on this device, for home and history. Read-only.

import { catalog } from './catalog'
import { firstPlacementFor } from '../domain/placement'
import { db as defaultDb, type PlacementResultRow, type PlainFitDb, type SetRow } from './db'
import type { SessionWithSets } from './workoutRepository'

export interface History {
  /** Every ended workout with its sets, newest first; includes ones with no sets. */
  ended: SessionWithSets[]
  /** The onboarding test the "New" tag compares with (`firstPlacementFor`). */
  firstPlacement: PlacementResultRow | null
}

export async function getHistory(database: PlainFitDb = defaultDb): Promise<History> {
  return database.transaction(
    'r',
    [database.workoutSessions, database.sets, database.placementResults, database.userPrograms],
    async () => {
      // A workout in progress has no endedAt, so the index leaves it out.
      const sessions = await database.workoutSessions.orderBy('endedAt').reverse().toArray()
      const sets = await database.sets
        .where('sessionId')
        .anyOf(sessions.map((s) => s.id))
        .toArray()
      // One pass, so the cost grows with sets, not sessions × sets.
      const bySession = new Map<string, SetRow[]>()
      for (const set of sets) {
        const group = bySession.get(set.sessionId)
        if (group) group.push(set)
        else bySession.set(set.sessionId, [set])
      }
      const ended = sessions.map((session) => ({ session, sets: bySession.get(session.id) ?? [] }))
      const program = await database.userPrograms.toCollection().first()
      const placements = await database.placementResults.toArray()
      const firstPlacement = program
        ? firstPlacementFor(placements, program.programSlug, catalog)
        : (placements.toSorted((a, b) => a.takenAt.localeCompare(b.takenAt))[0] ?? null)
      return { ended, firstPlacement }
    },
  )
}

/** One ended workout with its sets; null if unknown or still in progress. */
export async function getEndedSession(
  id: string,
  database: PlainFitDb = defaultDb,
): Promise<SessionWithSets | null> {
  return database.transaction('r', [database.workoutSessions, database.sets], async () => {
    const session = await database.workoutSessions.get(id)
    if (!session || session.status !== 'ended') return null
    const sets = await database.sets.where('sessionId').equals(id).toArray()
    return { session, sets }
  })
}
