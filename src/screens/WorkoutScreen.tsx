import { useEffect, useRef, useState } from 'react'
import { useFetcher, useLoaderData } from 'react-router'
import type { WorkoutActionData, WorkoutData, WorkoutIntent } from '../app/workoutRoute'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { catalog, exerciseAt, exerciseBySlug } from '../data/catalog'
import { isPickedPosition, slotFor } from '../domain/exerciseTypes'
import { useCatalog, useFormats, useT } from '../hooks/useLanguage'
import { useWakeLock } from '../hooks/useWakeLock'
import { playTone, unlockAudio, vibrate } from '../platform/feedback'
import { currentStep, isLastSlot, type Rating, type SessionPlanEntry } from '../domain/workout'
import { FinishStep } from './workout/FinishStep'
import { RatingStep } from './workout/RatingStep'
import { RestStep } from './workout/RestStep'
import { SetStep } from './workout/SetStep'

interface Pending {
  intent: WorkoutIntent
  /** Rest to show after a successful write, if a set comes next. */
  restSec?: number
}

/**
 * The workout player (spec AC6-AC24). The current step is always derived from
 * the saved session, so a reload resumes where the user left off. Only the
 * rest countdown, the open dialog and in-progress inputs live in memory.
 */
export function WorkoutScreen() {
  const { session, sets, soundOn } = useLoaderData<WorkoutData>()
  useWakeLock(true)
  const t = useT()
  const formats = useFormats()
  // Names in the language on screen; logic (rest, slots) reads the plain catalog.
  const shown = useCatalog()
  const SAVE_WORKOUT_FAILED = t.workout.saveFailed
  const fetcher = useFetcher<WorkoutActionData>()
  const soundFetcher = useFetcher<WorkoutActionData>()
  const [pending, setPending] = useState<Pending | null>(null)
  const [seenData, setSeenData] = useState(fetcher.data)
  const [failed, setFailed] = useState<WorkoutIntent | null>(null)
  const [rest, setRest] = useState<{ id: number; restSec: number } | null>(null)
  const [dialog, setDialog] = useState<'end' | 'too-hard' | null>(null)

  const step = currentStep(session.plan, sets, session.skipped)

  // A write settled and the loader revalidated: show rest, or the error.
  // (Adjusting state while rendering, as React recommends over an effect.)
  if (fetcher.state === 'idle' && fetcher.data !== seenData) {
    setSeenData(fetcher.data)
    if (pending) {
      setPending(null)
      if (fetcher.data && 'ok' in fetcher.data) {
        setDialog(null)
        if (pending.restSec !== undefined && step.kind === 'set') {
          setRest({ id: (rest?.id ?? 0) + 1, restSec: pending.restSec })
        }
      } else {
        setFailed(pending.intent)
      }
    }
  }

  // The switch shows the choice at once; if saving it fails, the loader still
  // holds the old value, so the switch goes back to it.
  const sound = soundFetcher.formData ? soundFetcher.formData.get('value') === 'on' : soundOn
  const soundFailed =
    soundFetcher.state === 'idle' && soundFetcher.data !== undefined && 'error' in soundFetcher.data
  const soundRef = useRef(sound)
  useEffect(() => {
    soundRef.current = sound
  })

  const busy = fetcher.state !== 'idle'
  const submit = (fields: Record<string, string | number>, next: Pending) => {
    if (busy) return
    // Each save tap may lead to a countdown: keep audio unlocked for its tone
    // (iOS), also after a reload dropped the earlier unlock.
    unlockAudio()
    setPending(next)
    setFailed(null)
    void fetcher.submit({ ...fields, intent: next.intent, sessionId: session.id }, { method: 'post' })
  }

  const cue = () => {
    if (soundRef.current) playTone()
    vibrate()
  }
  const changeSound = (on: boolean) => {
    void soundFetcher.submit(
      { intent: 'sound', value: on ? 'on' : 'off', sessionId: session.id },
      { method: 'post' },
    )
  }

  // The plan's order is the workout order (exercise types plan, decision 3).
  const plan = session.plan
  const entryAt = (position: number): SessionPlanEntry => {
    const entry = plan.find((e) => e.position === position)
    if (!entry) throw new Error(`No plan entry at position ${position}`)
    return entry
  }
  const restSecAt = (position: number) =>
    slotFor(session.programSlug, session.dayCode, position, catalog).restSec
  const isLast = (position: number) => isLastSlot(plan, session.skipped, position)

  const closeDialog = () => {
    setDialog(null)
    setFailed(null)
  }

  if (rest && step.kind === 'set') {
    const next = entryAt(step.position)
    return (
      <RestStep
        key={rest.id}
        restSec={rest.restSec}
        upNext={t.workout.upNext(exerciseBySlug(next.exerciseSlug, shown).name, step.setNumber, next.sets)}
        upNextSlug={next.exerciseSlug}
        soundOn={sound}
        soundFailed={soundFailed}
        onSoundChange={changeSound}
        onCue={cue}
        onDone={() => setRest(null)}
      />
    )
  }

  if (step.kind === 'set') {
    const entry = entryAt(step.position)
    const exercise = exerciseBySlug(entry.exerciseSlug, shown)
    const last = isLast(entry.position)
    const lastSetOfSlot = step.setNumber === entry.sets
    // A picked exercise never switches: "Too hard / pain" skips it (choose individual exercises spec AC19).
    const picked = isPickedPosition(entry.position)
    const easier = !picked && exercise.level > 1 ? exerciseAt(exercise.chain, exercise.level - 1, shown) : null
    return (
      <>
        <SetStep
          key={`${entry.position}-${step.setNumber}-${entry.exerciseSlug}`}
          exercise={exercise}
          exerciseNumber={plan.indexOf(entry) + 1}
          exerciseCount={plan.length}
          setNumber={step.setNumber}
          setCount={entry.sets}
          target={entry.target}
          busy={busy}
          saveFailed={failed === 'log-set'}
          onCue={cue}
          onEnd={() => setDialog('end')}
          onTooHard={() => setDialog('too-hard')}
          onLog={(result) =>
            submit(
              { position: entry.position, setNumber: step.setNumber, result },
              // After the slot's last set the rating comes first, then rest.
              { intent: 'log-set', restSec: lastSetOfSlot ? undefined : restSecAt(entry.position) },
            )
          }
        />
        {dialog === 'too-hard' && easier && (
          <ConfirmDialog
            title={t.workout.easierTitle}
            confirmLabel={t.workout.easierConfirm}
            cancelLabel={t.common.cancel}
            busy={busy}
            error={failed === 'too-hard' ? SAVE_WORKOUT_FAILED : null}
            onCancel={closeDialog}
            onConfirm={() =>
              submit({ position: entry.position, fromSlug: exercise.slug }, { intent: 'too-hard' })
            }
          >
            <p>{t.workout.painNote}</p>
            <p>{t.workout.easierNext(easier.name)}</p>
          </ConfirmDialog>
        )}
        {dialog === 'too-hard' && !easier && (
          <ConfirmDialog
            title={t.workout.skipTitle}
            confirmLabel={t.workout.skipConfirm}
            cancelLabel={t.common.cancel}
            busy={busy}
            error={failed === 'skip' ? SAVE_WORKOUT_FAILED : null}
            onCancel={closeDialog}
            onConfirm={() =>
              submit(
                { position: entry.position, finish: last ? 'yes' : 'no' },
                { intent: 'skip', restSec: last ? undefined : restSecAt(entry.position) },
              )
            }
          >
            <p>{t.workout.painNote}</p>
            <p>{picked ? t.workout.pickedSkipLine : t.workout.easiest}</p>
          </ConfirmDialog>
        )}
        {dialog === 'end' && (
          <ConfirmDialog
            title={t.workout.endTitle}
            confirmLabel={t.workout.endWorkout}
            cancelLabel={t.workout.keepGoing}
            confirmVariant="danger"
            busy={busy}
            error={failed === 'end' ? SAVE_WORKOUT_FAILED : null}
            onCancel={closeDialog}
            onConfirm={() => submit({}, { intent: 'end' })}
          >
            <p>{sets.length > 0 ? t.workout.setsSaved : t.workout.nothingLogged}</p>
          </ConfirmDialog>
        )}
      </>
    )
  }

  if (step.kind === 'done') {
    const day = shown.programDays.find(
      (d) => d.programSlug === session.programSlug && d.dayCode === session.dayCode,
    )
    return (
      <FinishStep
        workoutLabel={day ? formats.workoutLabel(day.dayCode, day.name) : t.workout.workout}
        busy={busy}
        saveFailed={failed === 'rate' || failed === 'skip' || failed === 'end'}
        onFinish={() => submit({}, { intent: 'end' })}
      />
    )
  }

  const { position } = step
  const entry = entryAt(position)
  const last = isLast(position)
  return (
    <RatingStep
      key={position}
      exerciseName={exerciseBySlug(entry.exerciseSlug, shown).name}
      last={last}
      busy={busy}
      saveFailed={failed === 'rate'}
      onSubmit={(rating: Rating) =>
        submit(
          { position, rating, finish: last ? 'yes' : 'no' },
          { intent: 'rate', restSec: last ? undefined : restSecAt(position) },
        )
      }
    />
  )
}
