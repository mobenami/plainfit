import { ExerciseThumbnail } from '../../components/ExerciseThumbnail'
import { exerciseBySlug } from '../../data/catalog'
import type { LevelChange } from '../../domain/workout'
import styles from '../WorkoutSummaryScreen.module.css'

/**
 * One summary card for a level change or an extra set (spec AC27), with a
 * thumbnail of the variant for next time (exercise illustrations AC8).
 */
export function LevelChangeCard({ change }: { change: LevelChange }) {
  if (change.kind === 'extra-set') {
    return (
      <li className={`${styles.accentCard} ${styles.withThumbnail}`} data-testid="level-change">
        <ExerciseThumbnail slug={change.exerciseSlug} />
        <p>
          Next time: {change.sets} sets of {exerciseBySlug(change.exerciseSlug).name}
        </p>
      </li>
    )
  }
  const to = exerciseBySlug(change.toSlug)
  if (change.kind === 'up') {
    return (
      <li className={`${styles.accentCard} ${styles.withThumbnail}`} data-testid="level-change">
        <ExerciseThumbnail slug={to.slug} />
        <div className={styles.cardText}>
          <p className={styles.cardTitle}>
            Level up: {exerciseBySlug(change.fromSlug).name} → {to.name}
          </p>
          {to.cues && <p>{to.cues}</p>}
        </div>
      </li>
    )
  }
  return (
    <li className={`${styles.card} ${styles.withThumbnail}`} data-testid="level-change">
      <ExerciseThumbnail slug={to.slug} />
      <p>Next time: {to.name}</p>
    </li>
  )
}
