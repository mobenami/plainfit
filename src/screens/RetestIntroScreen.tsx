import { useNavigate, useRouteLoaderData } from 'react-router'
import type { RetestData } from '../app/retestRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { useT } from '../hooks/useLanguage'
import { unlockAudio } from '../platform/feedback'
import styles from './Onboarding.module.css'

/** `/retest` (retest spec AC3), or why it can't start yet (AC6). */
export function RetestIntroScreen() {
  const data = useRouteLoaderData<RetestData>('retest')
  const navigate = useNavigate()
  const t = useT()
  const blocked = data?.blocked ?? false

  const action = blocked ? (
    <Button
      onClick={() => {
        // The resume tap unlocks audio for the rest tone, as on home (iOS).
        unlockAudio()
        navigate('/workout')
      }}
    >
      {t.common.resumeWorkout}
    </Button>
  ) : (
    // The first of the selected tests (exercise types spec AC23).
    <Button onClick={() => navigate(`/retest/${data?.tests[0] ?? 'push-ups'}`)}>{t.retest.start}</Button>
  )

  return (
    <Screen actions={action}>
      <ScreenHeader title={t.retest.title} backTo="/" />
      <p className={styles.text}>
        {blocked
          ? t.placement.blocked
          : (data?.tests.length ?? 3) === 3
            ? t.retest.allTests
            : t.retest.someTests(data?.testsText ?? '')}
      </p>
    </Screen>
  )
}
