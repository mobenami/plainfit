import { useEffect, useRef } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import type { SummaryData } from '../app/workoutRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { WorkoutLines } from '../components/WorkoutLines'
import { useCatalog, useFormats, useT } from '../hooks/useLanguage'
import { useWakeLock } from '../hooks/useWakeLock'
import { vibrate } from '../platform/feedback'
import { formatSummaryLines } from '../domain/workout'
import { LevelChangeCard } from './summary/LevelChangeCard'
import styles from './WorkoutSummaryScreen.module.css'

/** "Workout done": what was logged and each level change (spec AC26-AC28). */
export function WorkoutSummaryScreen() {
  const { session, sets } = useLoaderData<SummaryData>()
  const navigate = useNavigate()
  useWakeLock(true)
  const t = useT()
  const formats = useFormats()
  const catalog = useCatalog()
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
  const lines = formatSummaryLines(session.plan, sets, catalog, formats)

  return (
    <Screen actions={<Button onClick={() => navigate('/', { replace: true })}>{t.common.done}</Button>}>
      <h1 className={styles.title}>{t.summary.title}</h1>
      {day && <p className={styles.muted}>{formats.workoutLabel(day.dayCode, day.name)}</p>}
      <WorkoutLines lines={lines} thumbnails />
      {session.levelChanges.length > 0 && (
        <ul className={styles.cards} aria-label={t.common.levelChanges}>
          {session.levelChanges.map((change, index) => (
            // Changes never reorder, so the index is a stable key.
            <LevelChangeCard key={index} change={change} />
          ))}
        </ul>
      )}
    </Screen>
  )
}
