import { useT } from '../hooks/useLanguage'
import styles from './Timer.module.css'

interface TimerProps {
  /** Accessible name, e.g. "Time left". */
  label: string
  seconds: number
}

/** The large countdown or stopwatch readout: "<n> s" ("<n> שנ׳" in Hebrew). */
export function Timer({ label, seconds }: TimerProps) {
  const t = useT()
  return (
    <div role="timer" aria-label={label} className={styles.timer}>
      {t.common.seconds(seconds)}
    </div>
  )
}
