import { Link, useLoaderData } from 'react-router'
import type { HistoryData } from '../app/historyRoute'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { ProgressChart } from './history/ProgressChart'
import styles from './HistoryScreen.module.css'

/** Past workouts and progress per chain (history spec AC12-AC17). */
export function HistoryScreen() {
  const { series, workouts, canRetest } = useLoaderData<HistoryData>()

  return (
    <Screen>
      <ScreenHeader title="History" backTo="/" />
      {workouts.length === 0 ? (
        <p className={styles.muted}>No workouts yet. Start your first one.</p>
      ) : (
        <>
          <section className={styles.section} aria-labelledby="history-progress">
            <h2 id="history-progress" className={styles.heading}>
              Progress
            </h2>
            {series.map((s) => (
              <ProgressChart key={s.chain} series={s} />
            ))}
          </section>
          <section className={styles.section} aria-labelledby="history-workouts">
            <h2 id="history-workouts" className={styles.heading}>
              Workouts
            </h2>
            <ul className={styles.list}>
              {workouts.map((w) => (
                <li key={w.id}>
                  <Link to={`/history/${w.id}`} className={styles.link}>
                    {w.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      {/* Exercise types spec AC26: no tested type selected, nothing to retake. */}
      {canRetest && (
        <Link to="/retest" className={styles.retestLink}>
          Retake placement test
        </Link>
      )}
    </Screen>
  )
}
