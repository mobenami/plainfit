import { Form } from 'react-router'
import { ACCOUNT_INTENTS } from '../../app/accountRoute'
import { Button } from '../../components/Button'
import { useT } from '../../hooks/useLanguage'
import styles from './Account.module.css'

/** Email link spec AC1, AC6: after the email was sent. The link finishes sign-in, so there is no primary action. */
export function CheckEmailStep({ email }: { email: string }) {
  const t = useT()
  return (
    <>
      {/* <bdi>: the address keeps its own order inside Hebrew text (Hebrew language support spec AC20). */}
      <p>
        {t.account.sentBefore}
        <bdi>{email}</bdi>
        {t.account.sentAfter}
      </p>
      <p className={styles.note}>{t.account.linkNote}</p>
      <div className={styles.row}>
        <Form method="post" className={styles.inline}>
          <input type="hidden" name="intent" value={ACCOUNT_INTENTS.sendEmail} />
          <input type="hidden" name="step" value="sent" />
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="secondary">
            {t.account.sendAgain}
          </Button>
        </Form>
        <Form method="post" className={styles.inline}>
          <input type="hidden" name="intent" value={ACCOUNT_INTENTS.changeEmail} />
          <input type="hidden" name="email" value={email} />
          <Button type="submit" variant="secondary">
            {t.account.differentEmail}
          </Button>
        </Form>
      </div>
    </>
  )
}
