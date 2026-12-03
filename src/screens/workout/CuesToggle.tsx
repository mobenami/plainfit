import { useId, useState } from 'react'
import styles from './Workout.module.css'

/** "Show cues": the exercise's cue, collapsed by default (spec AC6). */
export function CuesToggle({ cue }: { cue: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type="button"
        className={styles.cuesButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        Show cues
      </button>
      <p id={id} className={styles.cue} hidden={!open}>
        {cue}
      </p>
    </>
  )
}
