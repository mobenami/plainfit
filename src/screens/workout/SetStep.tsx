import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { ExerciseDemo } from '../../components/ExerciseDemo'
import { Screen } from '../../components/Screen'
import { Stepper } from '../../components/Stepper'
import { Timer } from '../../components/Timer'
import type { Exercise } from '../../data/catalog/types'
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion'
import { formatAmount } from '../../domain/workout'
import { useFormats, useT } from '../../hooks/useLanguage'
import { CuesToggle } from './CuesToggle'
import { useTimedSet } from './useTimedSet'
import styles from './Workout.module.css'

interface SetStepProps {
  exercise: Exercise
  exerciseNumber: number
  exerciseCount: number
  setNumber: number
  setCount: number
  target: number
  busy: boolean
  /** Show the set's save error (spec AC21). */
  saveFailed: boolean
  onLog: (result: number) => void
  onTooHard: () => void
  onEnd: () => void
  /** Tone (if sound is on) and vibration at the end of a countdown. */
  onCue: () => void
}

/** One set: progress, exercise, target, the result input and "Log set" (spec AC6-AC11). */
export function SetStep(props: SetStepProps) {
  const { exercise, target } = props
  const seconds = exercise.measure === 'seconds'
  const t = useT()
  const formats = useFormats()
  const [reps, setReps] = useState(target)
  const targetLabelId = useId()
  const timed = useTimedSet(target, exercise.perSide, props.onCue)
  const timerRef = useRef<HTMLDivElement>(null)
  const reducedMotion = usePrefersReducedMotion()
  // Read through a ref, so changing the setting mid-countdown doesn't scroll again.
  const reducedMotionRef = useRef(reducedMotion)
  useEffect(() => {
    reducedMotionRef.current = reducedMotion
  }, [reducedMotion])

  // With the demo above it, a running countdown can fall behind the pinned
  // actions on a short screen: bring it into view when it starts, each side.
  useEffect(() => {
    if (timed.phase !== 'running') return
    const element = timerRef.current
    // jsdom has no scrolling.
    if (element && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'center', behavior: reducedMotionRef.current ? 'instant' : 'smooth' })
    }
  }, [timed.phase, timed.side])

  const logButton = (result: number) => (
    <Button busy={props.busy} onClick={() => props.onLog(result)}>
      {t.workout.logSet}
    </Button>
  )
  const tooHard = (
    <Button variant="secondary" onClick={props.onTooHard}>
      {t.workout.tooHard}
    </Button>
  )

  let actions
  if (!seconds) {
    actions = (
      <>
        {tooHard}
        {logButton(reps)}
      </>
    )
  } else if (timed.phase === 'running') {
    actions = (
      <>
        {tooHard}
        <Button onClick={timed.stop}>{t.common.stop}</Button>
      </>
    )
  } else if (timed.phase === 'done') {
    actions = (
      <>
        {tooHard}
        <Button variant="secondary" onClick={timed.restart}>
          {t.common.restart}
        </Button>
        {logButton(timed.held)}
      </>
    )
  } else {
    actions = (
      <>
        {tooHard}
        <Button onClick={timed.start}>{t.common.start}</Button>
      </>
    )
  }

  return (
    <Screen actions={actions}>
      <div className={styles.topBar}>
        <button type="button" className={styles.endButton} onClick={props.onEnd}>
          {t.workout.endWorkout}
        </button>
      </div>
      <div className={styles.progress}>
        <p>{t.workout.exerciseOf(props.exerciseNumber, props.exerciseCount)}</p>
        <p>{t.workout.setOf(props.setNumber, props.setCount)}</p>
      </div>
      <div>
        <h1 className={styles.heading}>{exercise.name}</h1>
        <p className={styles.muted}>{t.workout.level(exercise.level)}</p>
      </div>
      <ExerciseDemo slug={exercise.slug} />
      <div className={styles.targetBox}>
        <p id={targetLabelId} className={styles.targetLabel}>
          {t.workout.target}
        </p>
        <output aria-labelledby={targetLabelId} className={styles.target} data-testid="set-target">
          {formatAmount(target, exercise.measure, exercise.perSide, formats)}
        </output>
      </div>
      {exercise.cues && <CuesToggle cue={exercise.cues} />}
      {seconds && exercise.perSide && timed.phase !== 'done' && (
        <p className={styles.side}>{timed.side === 'left' ? t.workout.leftSide : t.workout.rightSide}</p>
      )}
      {/* While the right side waits to start, the left side's countdown is hidden. */}
      {seconds && timed.timerShown && timed.phase !== 'ready' && (
        <div ref={timerRef}>
          <Timer label={t.common.timeLeft} seconds={timed.remaining} />
        </div>
      )}
      {seconds && timed.timeUp && timed.phase === 'done' && (
        <p className={styles.status}>{t.common.timesUp}</p>
      )}
      {!seconds && <Stepper label={t.workout.repsDone(exercise.perSide)} value={reps} onChange={setReps} />}
      {seconds && timed.phase === 'done' && (
        <Stepper label={t.workout.secondsHeld(exercise.perSide)} value={timed.held} onChange={timed.setHeld} />
      )}
      {props.saveFailed && (
        <p role="alert" className={styles.alert}>
          {t.workout.setSaveFailed}
        </p>
      )}
    </Screen>
  )
}
