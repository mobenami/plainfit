import { ConfirmDialog } from '../../components/ConfirmDialog'

interface LinkConfirmDialogProps {
  email: string
  /** The device has workouts that signing in adds to the account. */
  localData: boolean
  busy: boolean
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** Email link spec AC15-AC18: a link this browser didn't ask for. Focus starts on "Cancel". */
export function LinkConfirmDialog({ email, localData, busy, error, onConfirm, onCancel }: LinkConfirmDialogProps) {
  return (
    <ConfirmDialog
      title={`Sign in as ${email}?`}
      confirmLabel="Sign in"
      cancelLabel="Cancel"
      busy={busy}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>This sign-in link wasn't requested on this device. Continue only if you asked for it.</p>
      {localData && <p>Your workouts on this device will be added to this account.</p>}
    </ConfirmDialog>
  )
}
