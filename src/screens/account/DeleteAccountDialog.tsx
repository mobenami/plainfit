import { ConfirmDialog } from '../../components/ConfirmDialog'

interface DeleteAccountDialogProps {
  busy: boolean
  /** The AC24 offline or failure message, shown in the dialog. */
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** AC24. Focus starts on "Cancel". */
export function DeleteAccountDialog({ busy, error, onConfirm, onCancel }: DeleteAccountDialogProps) {
  return (
    <ConfirmDialog
      title="Delete account?"
      confirmLabel="Delete account"
      cancelLabel="Cancel"
      confirmVariant="danger"
      busy={busy}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>This permanently deletes your account and all your workouts, on every device. This can&apos;t be undone.</p>
    </ConfirmDialog>
  )
}
