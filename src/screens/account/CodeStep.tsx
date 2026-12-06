import { Form } from 'react-router'
import { ACCOUNT_INTENTS } from '../../app/accountRoute'
import { Button } from '../../components/Button'
import styles from './Account.module.css'

export const CODE_FORM_ID = 'account-code'

/** AC5, AC6: after the email was sent. "Sign in" (the primary action) submits CODE_FORM_ID. */
export function CodeStep({ email }: { email: string }) {
  return (
    <>
      <p>We sent a sign-in link and a 6-digit code to {email}.</p>
      <p className={styles.note}>Open the link on this device, or enter the code here.</p>
      <Form method="post" id={CODE_FORM_ID} className={styles.form} noValidate>
        <input type="hidden" name="intent" value={ACCOUNT_INTENTS.verifyCode} />
        <input type="hidden" name="email" value={email} />
        <label className={styles.field}>
          <span className={styles.label}>6-digit code</span>
          <input
            className={styles.input}
            type="text"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
          />
        </label>
      </Form>
      <div className={styles.row}>
        <Form method="post" className={styles.inline}>
          <input type="hidden" name="intent" value={ACCOUNT_INTENTS.sendEmail} />
          <input type="hidden" name="step" value="code" />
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
