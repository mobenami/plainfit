import type { Rating } from '../domain/workout'
import { useT } from '../hooks/useLanguage'
import styles from './RatingGroup.module.css'

const OPTIONS: readonly Rating[] = ['easy', 'good', 'hard']

interface RatingGroupProps {
  /** Accessible name of the group. */
  label: string
  value: Rating
  onChange: (value: Rating) => void
}

/** Easy / Good / Hard as three toggle buttons; exactly one is pressed. */
export function RatingGroup({ label, value, onChange }: RatingGroupProps) {
  const t = useT()
  return (
    <div role="group" aria-label={label} className={styles.group}>
      {OPTIONS.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          className={styles.option}
          onClick={() => onChange(option)}
        >
          {t.ratings[option]}
        </button>
      ))}
    </div>
  )
}
