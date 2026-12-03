import { useEffect, useRef } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import type { SummaryData } from '../app/workoutRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { catalog, exerciseBySlug } from '../data/catalog'
import { useWakeLock } from '../hooks/useWakeLock'
import { vibrate } from '../platform/feedback'
import { workoutLabel } from '../domain/program'
import { formatUnit, summaryLines } from '../domain/workout'
import { LevelChangeCard } from './summary/LevelChangeCard'
import styles from './WorkoutSummaryScreen.module.css'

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
      {lines.length === 0 && <p className={styles.muted}>No sets logged.</p>}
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
        <ul className={styles.cards} aria-label="Level changes">
          {session.levelChanges.map((change, index) => (
            // Changes never reorder, so the index is a stable key.
            <LevelChangeCard key={index} change={change} />
          ))}
        </ul>
      )}
    </Screen>
  )
}
