import { useLoaderData, useNavigate } from 'react-router'
import type { ResultData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { useCatalog, useT } from '../hooks/useLanguage'
import { ProgramDays } from './placement/ProgramDays'
import styles from './PlacementResultScreen.module.css'

export function PlacementResultScreen() {
  const { saved, days, minutes, exerciseTestLines } = useLoaderData<ResultData>()
  const navigate = useNavigate()
  const { placementResult } = saved
  const t = useT()
  // The program's name and description in the language on screen (Hebrew language support spec AC10).
  const program = useCatalog().programs.find((p) => p.slug === saved.program.slug) ?? saved.program

  return (
    <Screen actions={<Button onClick={() => navigate('/')}>{t.common.goToHome}</Button>}>
      <ScreenHeader title={t.result.title} />
      <section className={styles.card}>
        <h2 className={styles.programName}>{program.name}</h2>
        {program.description && <p className={styles.muted}>{program.description}</p>}
        {/* Choose individual exercises spec AC15: minutes for the next workout's exercises. */}
        <p>{t.result.daysAWeek(program.daysPerWeek, minutes)}</p>
      </section>
      {/* Exercise types spec AC9: only the tests taken; none taken, no list. Then
          each exercise test (choose individual exercises spec AC11). */}
      {(placementResult.pushUpsMax !== null ||
        placementResult.squats60s !== null ||
        placementResult.plankSec !== null ||
        exerciseTestLines.length > 0) && (
        <ul className={styles.results}>
          {placementResult.pushUpsMax !== null && <li>{t.result.pushUps(placementResult.pushUpsMax)}</li>}
          {placementResult.squats60s !== null && <li>{t.result.squats(placementResult.squats60s)}</li>}
          {placementResult.plankSec !== null && <li>{t.result.plank(placementResult.plankSec)}</li>}
          {exerciseTestLines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <ProgramDays days={days} />
    </Screen>
  )
}
