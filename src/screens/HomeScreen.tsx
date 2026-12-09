import { Form, Link, useActionData, useFetcher, useLoaderData, useNavigate, useNavigation } from 'react-router'
import { DISMISS_RETEST_INTENT, type HomeActionData, type HomeData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ExerciseThumbnail } from '../components/ExerciseThumbnail'
import { WorkoutLines } from '../components/WorkoutLines'
import { unlockAudio } from '../platform/feedback'
import styles from './HomeScreen.module.css'

/** Exercise types spec AC24: the prompt's body by the number of tests a retest runs. */
const RETEST_PROMPT: Record<number, string> = {
  1: "A quick test checks that your program still fits. Your levels won't go down.",
  2: "Two quick tests check that your program still fits. Your levels won't go down.",
  3: "Three quick tests check that your program still fits. Your levels won't go down.",
}

const NOTES = {
  deload: 'Deload week: one set fewer per exercise.',
  'welcome-back': "Welcome back. Today's targets are a bit lighter.",
} as const

export function HomeScreen() {
  const {
    programName,
    nextWorkout,
    inProgress,
    note,
    streak,
    perWeek,
    nextExercises,
    lastWorkout,
    retestDue,
    testCount,
  } = useLoaderData<HomeData>()
  // A fetcher, so "Not now" doesn't make "Start workout" busy or show its error.
  const dismiss = useFetcher<HomeActionData | null>()
  const dismissing = dismiss.state !== 'idle'
  const actionData = useActionData<HomeActionData>()
  const navigation = useNavigation()
  const navigate = useNavigate()
  const starting = navigation.state === 'submitting'

  // The tap that starts or resumes a workout unlocks audio for the rest tone (iOS).
  const actions = inProgress ? (
    <Button
      onClick={() => {
        unlockAudio()
        navigate('/workout')
      }}
    >
      Resume workout
    </Button>
  ) : (
    <Form method="post" className={styles.form}>
      <Button type="submit" busy={starting} onClick={unlockAudio}>
        Start workout
      </Button>
    </Form>
  )

  return (
    <Screen actions={actions}>
      <h1 className={styles.title}>PlainFit</h1>
      <section className={styles.card}>
        <p className={styles.program}>{programName}</p>
        <p>
          {streak.weeks > 0 && `${streak.weeks}-week streak · `}
          {streak.thisWeek} of {perWeek} this week
        </p>
      </section>
      {retestDue && (
        <section className={styles.card} aria-labelledby="home-retest">
          <h2 id="home-retest" className={styles.heading}>
            Time for a placement retest
          </h2>
          <p>{RETEST_PROMPT[testCount] ?? RETEST_PROMPT[3]}</p>
          <Link to="/retest" className={styles.retestLink}>
            Retake test
          </Link>
          <dismiss.Form method="post" className={styles.form}>
            <input type="hidden" name="intent" value={DISMISS_RETEST_INTENT} />
            <Button type="submit" variant="secondary" busy={dismissing}>
              Not now
            </Button>
          </dismiss.Form>
          {dismiss.data?.error === 'dismiss-failed' && !dismissing && (
            <p role="alert" className={styles.alert}>
              Couldn&apos;t save this on this device. Try again.
            </p>
          )}
        </section>
      )}
      <section className={styles.card}>
        <p>Next workout: {nextWorkout}</p>
        <ul className={styles.exercises} aria-label="Next workout exercises">
          {nextExercises.map((exercise) => (
            <li key={exercise.slug} className={styles.exercise}>
              <ExerciseThumbnail slug={exercise.slug} />
              {exercise.name}
              {exercise.isNew && (
                <>
                  {' '}
                  <span className={styles.tag}>New</span>
                </>
              )}
            </li>
          ))}
        </ul>
        {note && <p className={styles.note}>{NOTES[note]}</p>}
        {inProgress && <p className={styles.note}>Workout in progress</p>}
      </section>
      {lastWorkout ? (
        <section className={styles.card} aria-labelledby="home-last-workout">
          <h2 id="home-last-workout" className={styles.heading}>
            Last workout
          </h2>
          <Link to={`/history/${lastWorkout.id}`} className={styles.link}>
            {lastWorkout.title}
          </Link>
          <WorkoutLines lines={lastWorkout.lines} />
        </section>
      ) : (
        <p className={styles.note}>No workouts yet. Start your first one.</p>
      )}
      <Link to="/history" className={styles.historyLink}>
        History
      </Link>
      <Link to="/exercises" className={styles.historyLink}>
        Exercises
      </Link>
      <Link to="/account" className={styles.historyLink}>
        Account
      </Link>
      {actionData?.error === 'start-failed' && (
        <p role="alert" className={styles.alert}>
          Couldn&apos;t start the workout on this device. Try again.
        </p>
      )}
    </Screen>
  )
}
