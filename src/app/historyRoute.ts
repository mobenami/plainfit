import { redirect, type LoaderFunctionArgs } from 'react-router'
import { getEndedSession, getHistory } from '../data/historyRepository'
import { getSavedProgram } from '../data/onboardingRepository'
import type { LevelChange } from '../domain/workout'
import { retestTests } from '../domain/exerciseTypes'
import { catalog } from '../data/catalog'
import { progressSeries, type ChainSeries } from '../domain/history'
import { dayLabel } from '../domain/program'
import { formatSummaryLines, type FormattedLine } from '../domain/workout'
import { displayText } from '../i18n/display'
import { workoutTitle } from './loaders'

export interface HistoryData {
  /** History spec AC15-AC17. */
  series: ChainSeries[]
  /** AC12: every ended workout, newest first. */
  workouts: { id: string; title: string }[]
  /** Exercise types spec AC26: a retest has tests to run. */
  canRetest: boolean
}

/** `/history` (history spec AC12-AC13, AC15-AC17, AC20). */
export async function historyLoader(): Promise<HistoryData | Response> {
  const saved = await getSavedProgram()
  if (!saved) return redirect('/onboarding')
  const now = new Date()
  const { catalog: shown, formats } = displayText()
  const { ended } = await getHistory()
  const sessions = ended.flatMap(({ session, sets }) =>
    session.endedAt
      ? [
          {
            endedAt: new Date(session.endedAt),
            sets: sets.map((s) => ({
              exerciseSlug: s.exerciseSlug,
              result: s.result,
              createdAt: new Date(s.createdAt),
            })),
          },
        ]
      : [],
  )
  return {
    series: progressSeries({ sessions, programSlug: saved.program.slug, catalog: shown, formats, now }),
    workouts: ended.map(({ session }) => ({ id: session.id, title: workoutTitle(session, now) })),
    // Choose individual exercises spec AC23: a picked placement exercise has a test too.
    canRetest: retestTests({ types: saved.exerciseTypes, picks: saved.picks }, catalog).length > 0,
  }
}

export interface HistoryWorkoutData {
  label: string
  date: string
  lines: FormattedLine[]
  levelChanges: LevelChange[]
}

/** `/history/:id` (AC14, AC20): unknown or in-progress ids go back to the list. */
export async function historyWorkoutLoader({
  params,
}: LoaderFunctionArgs): Promise<HistoryWorkoutData | Response> {
  if (!(await getSavedProgram())) return redirect('/onboarding')
  const found = params.id ? await getEndedSession(params.id) : null
  const endedAt = found?.session.endedAt
  if (!found || !endedAt) return redirect('/history')
  const { session, sets } = found
  const { catalog: shown, formats } = displayText()
  return {
    label: dayLabel(session.programSlug, session.dayCode, shown, formats),
    date: formats.workoutDate(new Date(endedAt), new Date()),
    lines: formatSummaryLines(session.plan, sets, shown, formats),
    levelChanges: session.levelChanges,
  }
}
