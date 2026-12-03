import { useId, type ChangeEvent } from 'react'
import styles from './Stepper.module.css'

interface StepperProps {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
}

/** Clamps any input to a whole number in [min, max]; non-numbers become min. */
function clampWhole(raw: number, min: number, max: number): number {
  if (!Number.isFinite(raw)) return min
  return Math.min(max, Math.max(min, Math.trunc(raw)))
}

/** A whole-number input with large − and + buttons. */
export function Stepper({ label, value, onChange, min = 0, max = 999 }: StepperProps) {
  const id = useId()
  const set = (next: number) => onChange(clampWhole(next, min, max))
  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value.trim()
    set(text === '' ? min : Number(text))
  }
  return (
    <div className={styles.stepper}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.row}>
        <button type="button" className={styles.step} onClick={() => set(value - 1)}>
          <span aria-hidden="true">−</span>
          <span className={styles.visuallyHidden}>Decrease</span>
        </button>
        <input
          id={id}
          className={styles.input}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={handleInput}
        />
        <button type="button" className={styles.step} onClick={() => set(value + 1)}>
          <span aria-hidden="true">+</span>
          <span className={styles.visuallyHidden}>Increase</span>
        </button>
      </div>
    </div>
  )
}
