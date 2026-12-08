import { Form } from 'react-router'
import { ACCOUNT_INTENTS } from '../../app/accountRoute'
import { Button } from '../../components/Button'
import styles from './Account.module.css'

/** Email link spec AC1, AC6: after the email was sent. The link finishes sign-in, so there is no primary action. */
export function CheckEmailStep({ email }: { email: string }) {
  return (
    <>
      <p>We sent a sign-in link to {email}.</p>
      <p className={styles.note}>Open the link to sign in. It works once, for 1 hour.</p>
      <div className={styles.row}>
        <Form method="post" className={styles.inline}>
          <input type="hidden" name="intent" value={ACCOUNT_INTENTS.sendEmail} />
          <input type="hidden" name="step" value="sent" />
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="secondary">
            Send again
          </Button>
        </Form>
        <Form method="post" className={styles.inline}>
          <input type="hidden" name="intent" value={ACCOUNT_INTENTS.changeEmail} />
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="secondary">
            Use a different email
          </Button>
        </Form>
      </div>
    </>
  )
}
