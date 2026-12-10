import { Form, Link, useActionData, useFetcher, useLoaderData, useNavigate, useNavigation } from 'react-router'
import { DISMISS_RETEST_INTENT, type HomeActionData, type HomeData } from '../app/loaders'
import { Button } from '../components/Button'
import { LanguageButton } from '../components/LanguageButton'
import { Screen } from '../components/Screen'
import { ExerciseThumbnail } from '../components/ExerciseThumbnail'
import { WorkoutLines } from '../components/WorkoutLines'
import { useT } from '../hooks/useLanguage'
import { unlockAudio } from '../platform/feedback'
import styles from './HomeScreen.module.css'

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
  const t = useT()
  const notes = { deload: t.home.deload, 'welcome-back': t.home.welcomeBack } as const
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
      {t.common.resumeWorkout}
    </Button>
  ) : (
    <Form method="post" className={styles.form}>
      <Button type="submit" busy={starting} onClick={unlockAudio}>
        {t.home.startWorkout}
      </Button>
    </Form>
  )

  return (
    <Screen actions={actions}>
      <LanguageButton>
        <h1 className={styles.title}>PlainFit</h1>
      </LanguageButton>
      <section className={styles.card}>
        <p className={styles.program}>{programName}</p>
        <p>
          {streak.weeks > 0 && t.home.streak(streak.weeks)}
          {t.home.thisWeek(streak.thisWeek, perWeek)}
        </p>
      </section>
      {retestDue && (
        <section className={styles.card} aria-labelledby="home-retest">
          <h2 id="home-retest" className={styles.heading}>
            {t.home.retestHeading}
          </h2>
          {/* Exercise types spec AC24: the prompt's body by the number of tests a retest runs. */}
          <p>{t.home.retestPrompt(testCount)}</p>
          <Link to="/retest" className={styles.retestLink}>
            {t.home.retakeTest}
          </Link>
          <dismiss.Form method="post" className={styles.form}>
            <input type="hidden" name="intent" value={DISMISS_RETEST_INTENT} />
            <Button type="submit" variant="secondary" busy={dismissing}>
              {t.home.notNow}
            </Button>
          </dismiss.Form>
          {dismiss.data?.error === 'dismiss-failed' && !dismissing && (
            <p role="alert" className={styles.alert}>
              {t.home.dismissFailed}
            </p>
          )}
        </section>
      )}
      <section className={styles.card}>
        <p>{t.home.nextWorkout(nextWorkout)}</p>
        <ul className={styles.exercises} aria-label={t.home.nextWorkoutExercises}>
          {nextExercises.map((exercise) => (
            <li key={exercise.slug} className={styles.exercise}>
              <ExerciseThumbnail slug={exercise.slug} />
              {exercise.name}
              {exercise.isNew && (
                <>
                  {' '}
                  <span className={styles.tag}>{t.home.newTag}</span>
                </>
              )}
            </li>
          ))}
        </ul>
        {note && <p className={styles.note}>{notes[note]}</p>}
        {inProgress && <p className={styles.note}>{t.home.workoutInProgress}</p>}
      </section>
      {lastWorkout ? (
        <section className={styles.card} aria-labelledby="home-last-workout">
          <h2 id="home-last-workout" className={styles.heading}>
            {t.home.lastWorkout}
          </h2>
          <Link to={`/history/${lastWorkout.id}`} className={styles.link}>
            {lastWorkout.title}
          </Link>
          <WorkoutLines lines={lastWorkout.lines} />
        </section>
      ) : (
        <p className={styles.note}>{t.common.noWorkoutsYet}</p>
      )}
      <Link to="/history" className={styles.historyLink}>
        {t.home.history}
      </Link>
      <Link to="/exercises" className={styles.historyLink}>
        {t.home.exercises}
      </Link>
      <Link to="/account" className={styles.historyLink}>
        {t.home.account}
      </Link>
      {actionData?.error === 'start-failed' && (
        <p role="alert" className={styles.alert}>
          {t.home.startFailed}
        </p>
      )}
    </Screen>
  )
}
