import { Form } from 'react-router'
import { ACCOUNT_INTENTS } from '../../app/accountRoute'
import { Button } from '../../components/Button'
import { useT } from '../../hooks/useLanguage'
import styles from './Account.module.css'

interface SignInFormProps {
  /** The address typed before, kept after an error or "Use a different email". */
  email: string
  busy: boolean
}

/** AC3, AC5: the email part of the guest view. "Continue with Google" is the screen's primary action. */
export function SignInForm({ email, busy }: SignInFormProps) {
  const t = useT()
  return (
    <Form method="post" className={styles.form} noValidate>
      <input type="hidden" name="intent" value={ACCOUNT_INTENTS.sendEmail} />
      <label className={styles.field}>
        <span className={styles.label}>{t.account.email}</span>
        <input
          className={styles.input}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          defaultValue={email}
        />
      </label>
      <Button type="submit" variant="secondary" busy={busy}>
        {t.account.sendLink}
      </Button>
    </Form>
  )
}
