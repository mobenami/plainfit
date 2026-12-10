import { useLoaderData } from 'react-router'
import type { HistoryWorkoutData } from '../app/historyRoute'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { WorkoutLines } from '../components/WorkoutLines'
import { useT } from '../hooks/useLanguage'
import { LevelChangeCard } from './summary/LevelChangeCard'
import styles from './HistoryWorkoutScreen.module.css'

/** One past workout (history spec AC14): the summary's lines and cards, read-only. */
export function HistoryWorkoutScreen() {
  const { label, date, lines, levelChanges } = useLoaderData<HistoryWorkoutData>()
  const t = useT()

  return (
    <Screen>
      <ScreenHeader title={label} backTo="/history" />
      <p className={styles.muted}>{date}</p>
      <WorkoutLines lines={lines} thumbnails />
      {levelChanges.length > 0 && (
        <ul className={styles.cards} aria-label={t.common.levelChanges}>
          {levelChanges.map((change, index) => (
            // Changes never reorder, so the index is a stable key.
            <LevelChangeCard key={index} change={change} />
          ))}
        </ul>
      )}
    </Screen>
  )
}
