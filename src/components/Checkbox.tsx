import { useId, type ReactNode } from 'react'
import styles from './Checkbox.module.css'

interface CheckboxProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  /** Shown before the label, e.g. an exercise thumbnail (choose individual exercises spec AC1). */
  leading?: ReactNode
  disabled?: boolean
  /** Why the box is disabled, below the label and linked as its description (AC5). */
  hint?: string
}

/** A native checkbox with its visible label; the whole row is the tap target. */
export function Checkbox({ label, checked, onChange, leading, disabled = false, hint }: CheckboxProps) {
  const hintId = useId()
  // The hint sits outside the label: it describes the box without becoming part of its name.
  return (
    <div className={styles.item}>
      <label className={disabled ? `${styles.row} ${styles.disabled}` : styles.row}>
        <input
          type="checkbox"
          className={styles.box}
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? hintId : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        {leading}
        <span>{label}</span>
      </label>
      {hint && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
    </div>
  )
}
