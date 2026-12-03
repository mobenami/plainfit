import { exerciseBySlug } from '../../data/catalog'
import type { LevelChange } from '../../domain/workout'
import styles from '../WorkoutSummaryScreen.module.css'

/** One summary card for a level change or an extra set (spec AC27). */
export function LevelChangeCard({ change }: { change: LevelChange }) {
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
