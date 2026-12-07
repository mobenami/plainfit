import { Link, useNavigate, useRouteLoaderData } from 'react-router'
import type { OnboardingData } from '../app/loaders'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import styles from './OnboardingIntroScreen.module.css'

export function OnboardingIntroScreen() {
  const navigate = useNavigate()
  const data = useRouteLoaderData<OnboardingData>('onboarding')
  return (
    <Screen
      actions={
        <Button onClick={() => navigate('/onboarding/push-ups')}>Start placement test</Button>
      }
    >
      <h1 className={styles.title}>PlainFit</h1>
      <p className={styles.tagline}>Bodyweight workouts at home.</p>
      <p className={styles.text}>
        Three quick tests set your program and where you start: push-ups, squats in 60 seconds and
        a plank hold.
      </p>
      {data && !data.signedIn && (
        <Link to="/account" className={styles.link}>
          Already have an account? Sign in
        </Link>
      )}
    </Screen>
  )
}
