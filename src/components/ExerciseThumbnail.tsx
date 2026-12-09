import { ExerciseFigure } from './ExerciseFigure'
import styles from './ExerciseThumbnail.module.css'

/**
 * A small still drawing beside an exercise's name. Decorative: hidden from
 * assistive technology, since the name sits next to it (exercise illustrations AC9).
 */
export function ExerciseThumbnail({ slug }: { slug: string }) {
  return (
    <span className={styles.thumbnail} data-testid="exercise-thumbnail" data-exercise={slug}>
      <ExerciseFigure slug={slug} animated={false} aria-hidden="true" focusable="false" />
    </span>
  )
}
