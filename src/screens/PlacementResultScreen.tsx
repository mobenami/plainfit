import { useLoaderData, useNavigate } from 'react-router'
import type { ResultData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import styles from './PlacementResultScreen.module.css'

export function PlacementResultScreen() {
  const { saved, days } = useLoaderData<ResultData>()
  const navigate = useNavigate()
  const { program, placementResult } = saved

  return (
    <Screen actions={<Button onClick={() => navigate('/')}>Go to home</Button>}>
      <ScreenHeader title="Your program" />
      <section className={styles.card}>
        <h2 className={styles.programName}>{program.name}</h2>
        {program.description && <p className={styles.muted}>{program.description}</p>}
        <p>
          {program.daysPerWeek} days a week · about {program.estMinutes} min
        </p>
      </section>
      <ul className={styles.results}>
        <li>Push-ups: {placementResult.pushUpsMax}</li>
        <li>Squats in 60 s: {placementResult.squats60s}</li>
        <li>Plank: {placementResult.plankSec} s</li>
      </ul>
      <p className={styles.rotation}>
        You alternate the two workouts: A, B, A one week, then B, A, B the next.
      </p>
      {days.map((day) => (
        <section key={day.dayCode} className={styles.card} aria-labelledby={`day-${day.dayCode}`}>
          <h3 id={`day-${day.dayCode}`} className={styles.dayName}>
            {day.label}
          </h3>
          <ol className={styles.exercises}>
            {day.exercises.map((exercise) => (
              <li key={exercise.slug}>{exercise.name}</li>
            ))}
          </ol>
        </section>
      ))}
    </Screen>
  )
}
