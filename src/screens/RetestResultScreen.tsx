import { useLoaderData, useNavigate } from 'react-router'
import type { RetestResultData } from '../app/retestRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { exerciseAt } from '../data/catalog'
import { useCatalog, useT } from '../hooks/useLanguage'
import { ProgramDays } from './placement/ProgramDays'
import styles from './RetestResultScreen.module.css'

/** `/retest/result` (retest spec AC13-AC15). */
export function RetestResultScreen() {
  const { retest, days } = useLoaderData<RetestResultData>()
  const navigate = useNavigate()
  const { results, previous, fromProgram, raised } = retest
  const programChanged = fromProgram.slug !== retest.toProgram.slug
  const t = useT()
  const shown = useCatalog()
  // The new program's name and description in the language on screen (Hebrew language support spec AC10).
  const toProgram = shown.programs.find((p) => p.slug === retest.toProgram.slug) ?? retest.toProgram

  return (
    <Screen actions={<Button onClick={() => navigate('/')}>{t.common.goToHome}</Button>}>
      <ScreenHeader title={t.retest.resultsTitle} />
      {/* Exercise types spec AC25: the tests taken; "(was n)" only with an earlier result. */}
      <ul className={styles.results}>
        {results.pushUpsMax !== null && (
          <li>
            {t.result.pushUps(results.pushUpsMax)}
            {previous.pushUpsMax !== null && t.retest.was(previous.pushUpsMax)}
          </li>
        )}
        {results.squats60s !== null && (
          <li>
            {t.result.squats(results.squats60s)}
            {previous.squats60s !== null && t.retest.was(previous.squats60s)}
          </li>
        )}
        {results.plankSec !== null && (
          <li>
            {t.result.plank(results.plankSec)}
            {previous.plankSec !== null && t.retest.wasSeconds(previous.plankSec)}
          </li>
        )}
      </ul>
      <section className={styles.card} aria-labelledby="retest-changes">
        <h2 id="retest-changes" className={styles.heading}>
          {t.retest.whatChanged}
        </h2>
        <ul className={styles.changes}>
          {programChanged && (
            <li>
              <p className={styles.program}>{t.retest.newProgram(toProgram.name)}</p>
              {toProgram.description && <p className={styles.muted}>{toProgram.description}</p>}
              <p className={styles.muted}>{t.result.daysAWeek(toProgram.daysPerWeek, toProgram.estMinutes)}</p>
            </li>
          )}
          {raised.map((change) => (
            <li key={change.chain}>
              {t.common.change(
                exerciseAt(change.chain, change.fromLevel, shown).name,
                exerciseAt(change.chain, change.toLevel, shown).name,
              )}
            </li>
          ))}
          {!programChanged && raised.length === 0 && <li>{t.retest.unchanged}</li>}
        </ul>
      </section>
      <ProgramDays days={days} headingLevel={2} />
    </Screen>
  )
}
