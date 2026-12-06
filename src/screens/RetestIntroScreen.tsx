import { useNavigate, useRouteLoaderData } from 'react-router'
import type { RetestData } from '../app/retestRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { unlockAudio } from '../platform/feedback'
import styles from './Onboarding.module.css'

/** `/retest` (retest spec AC3), or why it can't start yet (AC6). */
export function RetestIntroScreen() {
  const data = useRouteLoaderData<RetestData>('retest')
  const navigate = useNavigate()
  const blocked = data?.blocked ?? false

  const action = blocked ? (
    <Button
      onClick={() => {
        // The resume tap unlocks audio for the rest tone, as on home (iOS).
        unlockAudio()
        navigate('/workout')
      }}
    >
      Resume workout
    </Button>
  ) : (
    <Button onClick={() => navigate('/retest/push-ups')}>Start retest</Button>
  )

  return (
    <Screen actions={action}>
      <ScreenHeader title="Placement retest" backTo="/" />
      <p className={styles.text}>
        {blocked
          ? 'Finish or end your workout first. Then you can retake the test.'
          : 'The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold.'}
      </p>
    </Screen>
  )
}
