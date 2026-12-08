import { useLoaderData, useNavigate } from 'react-router'
import type { ResultData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { ProgramDays } from './placement/ProgramDays'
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
      {/* Exercise types spec AC9: only the tests taken; none taken, no list. */}
      {(placementResult.pushUpsMax !== null ||
        placementResult.squats60s !== null ||
        placementResult.plankSec !== null) && (
        <ul className={styles.results}>
          {placementResult.pushUpsMax !== null && <li>Push-ups: {placementResult.pushUpsMax}</li>}
          {placementResult.squats60s !== null && <li>Squats in 60 s: {placementResult.squats60s}</li>}
          {placementResult.plankSec !== null && <li>Plank: {placementResult.plankSec} s</li>}
        </ul>
      )}
      <ProgramDays days={days} />
    </Screen>
  )
}
