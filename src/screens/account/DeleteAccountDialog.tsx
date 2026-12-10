import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useT } from '../../hooks/useLanguage'

interface DeleteAccountDialogProps {
  busy: boolean
  /** The AC24 offline or failure message, shown in the dialog. */
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}

/** AC24. Focus starts on "Cancel". */
export function DeleteAccountDialog({ busy, error, onConfirm, onCancel }: DeleteAccountDialogProps) {
  const t = useT()
  return (
    <ConfirmDialog
      title={t.account.deleteTitle}
      confirmLabel={t.account.deleteAccount}
      cancelLabel={t.common.cancel}
      confirmVariant="danger"
      busy={busy}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>{t.account.deleteBody}</p>
    </ConfirmDialog>
  )
}
