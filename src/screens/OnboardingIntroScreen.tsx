import { useNavigate } from 'react-router'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import styles from './OnboardingIntroScreen.module.css'

export function OnboardingIntroScreen() {
  const navigate = useNavigate()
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
    </Screen>
  )
}
