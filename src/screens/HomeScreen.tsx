import { Form, Link, useActionData, useLoaderData, useNavigate, useNavigation } from 'react-router'
import type { HomeActionData, HomeData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { WorkoutLines } from '../components/WorkoutLines'
import { unlockAudio } from '../platform/feedback'
import styles from './HomeScreen.module.css'

const NOTES = {
  deload: 'Deload week: one set fewer per exercise.',
  'welcome-back': "Welcome back. Today's targets are a bit lighter.",
} as const

export function HomeScreen() {
  const { programName, nextWorkout, inProgress, note, streak, perWeek, nextExercises, lastWorkout } =
    useLoaderData<HomeData>()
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
      <section className={styles.card}>
        <p>Next workout: {nextWorkout}</p>
        <ul className={styles.exercises} aria-label="Next workout exercises">
          {nextExercises.map((exercise) => (
            <li key={exercise.slug}>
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
      {actionData?.error === 'start-failed' && (
        <p role="alert" className={styles.alert}>
          Couldn&apos;t start the workout on this device. Try again.
        </p>
      )}
    </Screen>
  )
}
