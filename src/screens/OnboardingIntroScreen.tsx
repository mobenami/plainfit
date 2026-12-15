import { Link, useNavigate, useRouteLoaderData } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import type { OnboardingData } from '../app/loaders'
import { Button } from '../components/Button'
import { LanguageButton } from '../components/LanguageButton'
import { Screen } from '../components/Screen'
import { useT } from '../hooks/useLanguage'
import styles from './OnboardingIntroScreen.module.css'

export function OnboardingIntroScreen() {
  const navigate = useNavigate()
  const t = useT()
  const data = useRouteLoaderData<OnboardingData>('onboarding')
  const { resetDraft } = useOnboardingDraft()
  // Exercise types spec AC1: the default path runs all three tests with every
  // type, as before, whatever was chosen and abandoned on the exercises screen.
  const start = () => {
    resetDraft()
    navigate('/onboarding/push-ups')
  }
  return (
    <Screen actions={<Button onClick={start}>{t.intro.start}</Button>}>
      <LanguageButton>
        <h1 className={styles.title}>PlainFit</h1>
      </LanguageButton>
      <p className={styles.tagline}>{t.intro.tagline}</p>
      <p className={styles.text}>{t.intro.text}</p>
      {/* Choose individual exercises spec AC2: the screen starts with nothing checked. */}
      <Link to="/onboarding/exercises" className={styles.link} onClick={() => resetDraft({ types: [], picks: [] })}>
        {t.intro.chooseTypes}
      </Link>
      {data && !data.signedIn && (
        <Link to="/account" className={styles.link}>
          {t.intro.signIn}
        </Link>
      )}
    </Screen>
  )
}
