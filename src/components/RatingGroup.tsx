import type { Rating } from '../domain/workout'
import styles from './RatingGroup.module.css'

const OPTIONS: { value: Rating; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'good', label: 'Good' },
  { value: 'hard', label: 'Hard' },
]

interface RatingGroupProps {
  /** Accessible name of the group. */
  label: string
  value: Rating
  onChange: (value: Rating) => void
}

/** Easy / Good / Hard as three toggle buttons; exactly one is pressed. */
export function RatingGroup({ label, value, onChange }: RatingGroupProps) {
  return (
    <div role="group" aria-label={label} className={styles.group}>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={styles.option}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
