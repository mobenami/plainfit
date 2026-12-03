import styles from './Timer.module.css'

interface TimerProps {
  /** Accessible name, e.g. "Time left". */
  label: string
  seconds: number
}

/** The large countdown or stopwatch readout: "<n> s". */
export function Timer({ label, seconds }: TimerProps) {
  return (
    <div role="timer" aria-label={label} className={styles.timer}>
      {seconds} s
    </div>
  )
}
