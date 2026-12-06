import styles from './WorkoutLines.module.css'

/** A workout's results, one line per exercise ("Bodyweight Squat: 9, 8 reps"). */
export function WorkoutLines({ lines }: { lines: string[] }) {
  if (lines.length === 0) return <p className={styles.muted}>No sets logged.</p>
  return (
    <ul className={styles.list}>
      {lines.map((line, index) => (
        // Lines never reorder, and two lines can share a text, so the index is the key.
        <li key={index}>{line}</li>
      ))}
    </ul>
  )
}
