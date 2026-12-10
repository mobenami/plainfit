import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useT } from '../../hooks/useLanguage'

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
  const t = useT()
  return (
    <ConfirmDialog
      // <bdi>: the address keeps its own order inside Hebrew text (Hebrew language support spec AC20).
      title={
        <>
          {t.account.confirmBefore}
          <bdi>{email}</bdi>
          {t.account.confirmAfter}
        </>
      }
      confirmLabel={t.account.confirmSignIn}
      cancelLabel={t.common.cancel}
      busy={busy}
      error={error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>{t.account.confirmBody}</p>
      {localData && <p>{t.account.confirmLocalData}</p>}
    </ConfirmDialog>
  )
}
