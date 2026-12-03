import { Form, useActionData, useLoaderData, useNavigate, useNavigation } from 'react-router'
import type { HomeActionData, HomeData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { unlockAudio } from '../platform/feedback'
import styles from './HomeScreen.module.css'

const NOTES = {
  deload: 'Deload week: one set fewer per exercise.',
  'welcome-back': "Welcome back. Today's targets are a bit lighter.",
} as const

export function HomeScreen() {
  const { programName, nextWorkout, inProgress, note } = useLoaderData<HomeData>()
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
        <p>Next workout: {nextWorkout}</p>
        {note && <p className={styles.note}>{NOTES[note]}</p>}
        {inProgress && <p className={styles.note}>Workout in progress</p>}
      </section>
      {actionData?.error === 'start-failed' && (
        <p role="alert" className={styles.alert}>
          Couldn&apos;t start the workout on this device. Try again.
        </p>
      )}
    </Screen>
  )
}
