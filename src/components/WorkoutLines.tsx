import type { FormattedLine } from '../domain/workout'
import { useT } from '../hooks/useLanguage'
import { ExerciseThumbnail } from './ExerciseThumbnail'
import styles from './WorkoutLines.module.css'

interface WorkoutLinesProps {
  lines: FormattedLine[]
  /** Show each line's exercise thumbnail (summary and history detail: exercise illustrations AC7). */
  thumbnails?: boolean
}

/** A workout's results, one line per exercise ("Bodyweight Squat: 9, 8 reps"). */
export function WorkoutLines({ lines, thumbnails = false }: WorkoutLinesProps) {
  const t = useT()
  if (lines.length === 0) return <p className={styles.muted}>{t.common.noSetsLogged}</p>
  return (
    <ul className={styles.list}>
      {lines.map((line, index) => (
        // Lines never reorder, and two lines can share a text, so the index is the key.
        <li key={index} className={thumbnails ? styles.withThumbnail : undefined}>
          {thumbnails && <ExerciseThumbnail slug={line.exerciseSlug} />}
          {line.text}
        </li>
      ))}
    </ul>
  )
}
