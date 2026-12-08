import { useLoaderData, useNavigate } from 'react-router'
import type { RetestResultData } from '../app/retestRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { exerciseAt } from '../data/catalog'
import { ProgramDays } from './placement/ProgramDays'
import styles from './RetestResultScreen.module.css'

/** `/retest/result` (retest spec AC13-AC15). */
export function RetestResultScreen() {
  const { retest, days } = useLoaderData<RetestResultData>()
  const navigate = useNavigate()
  const { results, previous, fromProgram, toProgram, raised } = retest
  const programChanged = fromProgram.slug !== toProgram.slug

  return (
    <Screen actions={<Button onClick={() => navigate('/')}>Go to home</Button>}>
      <ScreenHeader title="Retest results" />
      {/* Exercise types spec AC25: the tests taken; "(was n)" only with an earlier result. */}
      <ul className={styles.results}>
        {results.pushUpsMax !== null && (
          <li>
            Push-ups: {results.pushUpsMax}
            {previous.pushUpsMax !== null && ` (was ${previous.pushUpsMax})`}
          </li>
        )}
        {results.squats60s !== null && (
          <li>
            Squats in 60 s: {results.squats60s}
            {previous.squats60s !== null && ` (was ${previous.squats60s})`}
          </li>
        )}
        {results.plankSec !== null && (
          <li>
            Plank: {results.plankSec} s{previous.plankSec !== null && ` (was ${previous.plankSec} s)`}
          </li>
        )}
      </ul>
      <section className={styles.card} aria-labelledby="retest-changes">
        <h2 id="retest-changes" className={styles.heading}>
          What changed
        </h2>
        <ul className={styles.changes}>
          {programChanged && (
            <li>
              <p className={styles.program}>New program: {toProgram.name}</p>
              {toProgram.description && <p className={styles.muted}>{toProgram.description}</p>}
              <p className={styles.muted}>
                {toProgram.daysPerWeek} days a week · about {toProgram.estMinutes} min
              </p>
            </li>
          )}
          {raised.map((change) => (
            <li key={change.chain}>
              {exerciseAt(change.chain, change.fromLevel).name} → {exerciseAt(change.chain, change.toLevel).name}
            </li>
          ))}
          {!programChanged && raised.length === 0 && <li>Your program and levels stay the same.</li>}
        </ul>
      </section>
      <ProgramDays days={days} headingLevel={2} />
    </Screen>
  )
}
