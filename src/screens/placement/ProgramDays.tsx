import { ExerciseThumbnail } from '../../components/ExerciseThumbnail'
import type { DayPlan } from '../../domain/program'
import { useFormats, useT } from '../../hooks/useLanguage'
import styles from './ProgramDays.module.css'

/**
 * The A/B rotation line and one region per workout day listing its exercises
 * in slot order. Shared by the onboarding and retest results.
 */
export function ProgramDays({ days, headingLevel = 3 }: { days: DayPlan[]; headingLevel?: 2 | 3 }) {
  // h3 under the onboarding result's program h2; h2 on the retest result, so the
  // days don't read as part of "What changed".
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const t = useT()
  const formats = useFormats()
  return (
    <>
      <p className={styles.rotation}>
        {t.result.rotation(formats.dayCode('A'), formats.dayCode('B'))}
      </p>
      {days.map((day) => (
        <section key={day.dayCode} className={styles.card} aria-labelledby={`day-${day.dayCode}`}>
          <Heading id={`day-${day.dayCode}`} className={styles.dayName}>
            {day.label}
          </Heading>
          <ol className={styles.exercises}>
            {day.exercises.map((exercise) => (
              <li key={exercise.slug}>
                <span className={styles.exercise}>
                  <ExerciseThumbnail slug={exercise.slug} />
                  {exercise.name}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  )
}
