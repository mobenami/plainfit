import { Form } from 'react-router'
import { ACCOUNT_INTENTS } from '../../app/accountRoute'
import { Button } from '../../components/Button'
import { useSyncStatus } from '../../hooks/useSyncStatus'
import styles from './Account.module.css'
import { useT } from '../../hooks/useLanguage'
import { statusKind } from './messages'

interface SignedInViewProps {
  email: string
  onDelete: () => void
}

/** AC20, AC21. "Sign out" is the screen's action at the bottom; "Delete account" sits apart from it. */
export function SignedInView({ email, onDelete }: SignedInViewProps) {
  const kind = statusKind(useSyncStatus(), navigator.onLine)
  const t = useT()
  return (
    <>
      <section className={styles.card}>
        {/* <bdi>: the address keeps its own order inside Hebrew text (Hebrew language support spec AC20). */}
        <p>
          {t.account.signedInAs}
          <bdi>{email}</bdi>
        </p>
        <p className={styles.note} role="status">
          {t.account.status[kind]}
        </p>
        {kind === 'failed' && (
          <Form method="post" className={styles.inline}>
            <input type="hidden" name="intent" value={ACCOUNT_INTENTS.syncNow} />
            <Button type="submit" variant="secondary">
              {t.common.tryAgain}
            </Button>
          </Form>
        )}
      </section>
      <Button variant="danger" onClick={onDelete}>
        {t.account.deleteAccount}
      </Button>
    </>
  )
}
