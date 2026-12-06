import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useOnboardingDraft } from '../app/useOnboardingDraft'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { Stepper } from '../components/Stepper'
import { exerciseBySlug } from '../data/catalog'
import styles from './Onboarding.module.css'
import type { PlacementStepProps } from './placement/types'

export function PushUpsScreen({ basePath = '/onboarding' }: PlacementStepProps) {
  const { draft, setDraft } = useOnboardingDraft()
  const [count, setCount] = useState(draft.pushUps ?? 0)
  const navigate = useNavigate()
  const cue = exerciseBySlug('push_up').cues

  const next = () => {
    setDraft({ pushUps: count })
    navigate(`${basePath}/squats`)
  }

  return (
    <Screen actions={<Button onClick={next}>Next</Button>}>
      <ScreenHeader title="Push-ups" backTo={basePath} />
      <p className={styles.text}>
        Do as many full push-ups as you can in one set. Stop when your form breaks. If you
        can&apos;t do one, leave it at 0.
      </p>
      {cue && <p className={styles.cue}>{cue}</p>}
      <Stepper label="Push-ups done" value={count} onChange={setCount} />
    </Screen>
  )
}
