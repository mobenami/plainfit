import { useState } from 'react'
import { useActionData, useNavigation } from 'react-router'
import type { PlacementActionData } from '../../app/loaders'

/**
 * The state of a placement submission on the screen that sends it: saving,
 * and the save or blocked error until the user starts over (`dismiss`) or
 * submits again.
 */
export function usePlacementSubmit() {
  const [errorDismissed, setErrorDismissed] = useState(false)
  const actionData = useActionData<PlacementActionData>()
  const navigation = useNavigation()
  const saving = navigation.state !== 'idle' && navigation.formAction !== undefined
  const shown = !saving && !errorDismissed
  return {
    saving,
    failed: actionData?.error === 'save-failed' && shown,
    blocked: actionData?.error === 'blocked' && shown,
    /** A new measurement hides the error from the previous, failed submission. */
    dismiss: () => setErrorDismissed(true),
    onSubmit: () => setErrorDismissed(false),
  }
}
