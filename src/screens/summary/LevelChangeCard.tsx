import { ExerciseThumbnail } from '../../components/ExerciseThumbnail'
import { exerciseBySlug } from '../../data/catalog'
import type { LevelChange } from '../../domain/workout'
import { useCatalog, useT } from '../../hooks/useLanguage'
import styles from '../WorkoutSummaryScreen.module.css'

/**
 * One summary card for a level change or an extra set (spec AC27), with a
 * thumbnail of the variant for next time (exercise illustrations AC8).
 */
export function LevelChangeCard({ change }: { change: LevelChange }) {
  const t = useT()
  const shown = useCatalog()
  if (change.kind === 'extra-set') {
    return (
      <li className={`${styles.accentCard} ${styles.withThumbnail}`} data-testid="level-change">
        <ExerciseThumbnail slug={change.exerciseSlug} />
        <p>{t.summary.extraSet(change.sets, exerciseBySlug(change.exerciseSlug, shown).name)}</p>
      </li>
    )
  }
  const to = exerciseBySlug(change.toSlug, shown)
  if (change.kind === 'up') {
    return (
      <li className={`${styles.accentCard} ${styles.withThumbnail}`} data-testid="level-change">
        <ExerciseThumbnail slug={to.slug} />
        <div className={styles.cardText}>
          <p className={styles.cardTitle}>
            {t.summary.levelUp(t.common.change(exerciseBySlug(change.fromSlug, shown).name, to.name))}
          </p>
          {to.cues && <p>{to.cues}</p>}
        </div>
      </li>
    )
  }
  return (
    <li className={`${styles.card} ${styles.withThumbnail}`} data-testid="level-change">
      <ExerciseThumbnail slug={to.slug} />
      <p>{t.summary.nextTime(to.name)}</p>
    </li>
  )
}
