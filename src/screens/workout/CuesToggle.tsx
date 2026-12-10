import { useId, useState } from 'react'
import { useT } from '../../hooks/useLanguage'
import styles from './Workout.module.css'

/** "Show cues": the exercise's cue, collapsed by default (spec AC6). */
export function CuesToggle({ cue }: { cue: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const t = useT()
  return (
    <>
      <button
        type="button"
        className={styles.cuesButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {t.workout.showCues}
      </button>
      <p id={id} className={styles.cue} hidden={!open}>
        {cue}
      </p>
    </>
  )
}
