import {
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { useT } from '../hooks/useLanguage'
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

/**
 * A whole-number input with large − and + buttons. Focusing the field selects
 * the number, so typing replaces it. While editing the field may be empty
 * (backspace works); an empty field counts as `min` and shows it again on blur.
 */
export function Stepper({ label, value, onChange, min = 0, max = 999 }: StepperProps) {
  const id = useId()
  const t = useT()
  // What the field shows while focused; null when not editing.
  const [draft, setDraft] = useState<string | null>(null)
  const justFocused = useRef(false)
  const set = (next: number) => onChange(clampWhole(next, min, max))
  const step = (delta: number) => {
    setDraft(null)
    set(value + delta)
  }
  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value.trim()
    // A half-typed number ("1e", "1-") also reads as ''. Keep the last good
    // value instead of reporting min while the field still shows the text.
    if (text === '' && event.target.validity.badInput) return
    if (text === '') {
      setDraft('')
      onChange(min)
      return
    }
    const next = clampWhole(Number(text), min, max)
    setDraft(String(next))
    onChange(next)
  }
  // A tap's mouseup would clear the selection made on focus (Android Chrome),
  // so suppress the mouseup of the tap that focused the field, and only that one.
  const handlePointerDown = (event: PointerEvent<HTMLInputElement>) => {
    justFocused.current = document.activeElement !== event.currentTarget
  }
  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    event.target.select()
  }
  const handleMouseUp = (event: MouseEvent<HTMLInputElement>) => {
    if (justFocused.current) event.preventDefault()
    justFocused.current = false
  }
  const handleBlur = () => {
    justFocused.current = false
    setDraft(null)
  }
  // Show the draft only while it still stands for the current value, so a
  // parent that changes the value during editing is shown at once.
  const draftMatches = draft !== null && (draft === '' ? value === min : Number(draft) === value)
  const shown = draftMatches ? draft : String(value)
  return (
    <div className={styles.stepper}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.row}>
        <button type="button" className={styles.step} onClick={() => step(-1)}>
          <span aria-hidden="true">−</span>
          <span className={styles.visuallyHidden}>{t.common.decrease}</span>
        </button>
        <input
          id={id}
          className={styles.input}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={shown}
          onChange={handleInput}
          onPointerDown={handlePointerDown}
          onFocus={handleFocus}
          onMouseUp={handleMouseUp}
          onBlur={handleBlur}
        />
        <button type="button" className={styles.step} onClick={() => step(1)}>
          <span aria-hidden="true">+</span>
          <span className={styles.visuallyHidden}>{t.common.increase}</span>
        </button>
      </div>
    </div>
  )
}
