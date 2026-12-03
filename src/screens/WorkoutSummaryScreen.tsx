import { useEffect, useRef } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import type { SummaryData } from '../app/workoutRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { catalog, exerciseBySlug } from '../data/catalog'
import { useWakeLock } from '../hooks/useWakeLock'
import { vibrate } from '../platform/feedback'
import { workoutLabel } from '../domain/program'
import { formatUnit, summaryLines, type LevelChange } from '../domain/workout'
import styles from './WorkoutSummaryScreen.module.css'

function LevelChangeCard({ change }: { change: LevelChange }) {
  if (change.kind === 'extra-set') {
    return (
      <li className={styles.accentCard} data-testid="level-change">
        Next time: {change.sets} sets of {exerciseBySlug(change.exerciseSlug).name}
      </li>
    )
  }
  const to = exerciseBySlug(change.toSlug)
  if (change.kind === 'up') {
    return (
      <li className={styles.accentCard} data-testid="level-change">
        <p className={styles.cardTitle}>
          Level up: {exerciseBySlug(change.fromSlug).name} → {to.name}
        </p>
        {to.cues && <p>{to.cues}</p>}
      </li>
    )
  }
  return (
    <li className={styles.card} data-testid="level-change">
      Next time: {to.name}
    </li>
  )
}

/** "Workout done": what was logged and each level change (spec AC26-AC28). */
export function WorkoutSummaryScreen() {
  const { session, sets } = useLoaderData<SummaryData>()
  const navigate = useNavigate()
  useWakeLock(true)
  const vibrated = useRef(false)
  const leveledUp = session.levelChanges.some((c) => c.kind === 'up')

  useEffect(() => {
    if (!leveledUp || vibrated.current) return
    vibrated.current = true
    vibrate()
  }, [leveledUp])

  const day = catalog.programDays.find(
    (d) => d.programSlug === session.programSlug && d.dayCode === session.dayCode,
  )
  const lines = summaryLines(session.plan, sets)

  return (
    <Screen actions={<Button onClick={() => navigate('/', { replace: true })}>Done</Button>}>
      <h1 className={styles.title}>Workout done</h1>
      {day && <p className={styles.muted}>{workoutLabel(day.dayCode, day.name)}</p>}
      <ul className={styles.list}>
        {lines.map((line) => {
          const exercise = exerciseBySlug(line.exerciseSlug)
          return (
            <li key={line.exerciseSlug}>
              {exercise.name}: {line.results.join(', ')} {formatUnit(exercise.measure, exercise.perSide)}
            </li>
          )
        })}
      </ul>
      {session.levelChanges.length > 0 && (
        <ul className={styles.cards}>
          {session.levelChanges.map((change, index) => (
            // Changes never reorder, so the index is a stable key.
            <LevelChangeCard key={index} change={change} />
          ))}
        </ul>
      )}
    </Screen>
  )
}
