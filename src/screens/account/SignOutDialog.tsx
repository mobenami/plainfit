import { ConfirmDialog } from '../../components/ConfirmDialog'

interface SignOutDialogProps {
  /** AC23: some changes haven't been uploaded yet. */
  unsynced: boolean
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** AC22, AC23. Focus starts on "Cancel". */
export function SignOutDialog({ unsynced, busy, onConfirm, onCancel }: SignOutDialogProps) {
  return (
    <ConfirmDialog
      title="Sign out?"
      confirmLabel={unsynced ? 'Sign out anyway' : 'Sign out'}
      cancelLabel="Cancel"
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>
        {unsynced
          ? "Some changes haven't synced yet. Signing out now loses them. Connect to the internet first to keep them."
          : "Your workouts stay in your account. This device's copy is removed. Sign in again to see them here."}
      </p>
    </ConfirmDialog>
  )
}
