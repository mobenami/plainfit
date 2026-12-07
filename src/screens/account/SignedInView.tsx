import { Form } from 'react-router'
import { ACCOUNT_INTENTS } from '../../app/accountRoute'
import { Button } from '../../components/Button'
import { useSyncStatus } from '../../hooks/useSyncStatus'
import styles from './Account.module.css'
import { STATUS_TEXT, statusKind } from './messages'

interface SignedInViewProps {
  email: string
  onDelete: () => void
}

/** AC20, AC21. "Sign out" is the screen's action at the bottom; "Delete account" sits apart from it. */
export function SignedInView({ email, onDelete }: SignedInViewProps) {
  const kind = statusKind(useSyncStatus(), navigator.onLine)
  return (
    <>
      <section className={styles.card}>
        <p>Signed in as {email}</p>
        <p className={styles.note} role="status">
          {STATUS_TEXT[kind]}
        </p>
        {kind === 'failed' && (
          <Form method="post" className={styles.inline}>
            <input type="hidden" name="intent" value={ACCOUNT_INTENTS.syncNow} />
            <Button type="submit" variant="secondary">
              Try again
            </Button>
          </Form>
        )}
      </section>
      <Button variant="danger" onClick={onDelete}>
        Delete account
      </Button>
    </>
  )
}
