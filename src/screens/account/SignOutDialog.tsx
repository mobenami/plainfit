import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useT } from '../../hooks/useLanguage'

interface SignOutDialogProps {
  /** AC23: some changes haven't been uploaded yet. */
  unsynced: boolean
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** AC22, AC23. Focus starts on "Cancel". */
export function SignOutDialog({ unsynced, busy, onConfirm, onCancel }: SignOutDialogProps) {
  const t = useT()
  return (
    <ConfirmDialog
      title={t.account.signOutTitle}
      confirmLabel={unsynced ? t.account.signOutAnyway : t.account.signOut}
      cancelLabel={t.common.cancel}
      busy={busy}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>{unsynced ? t.account.signOutUnsynced : t.account.signOutBody}</p>
    </ConfirmDialog>
  )
}
