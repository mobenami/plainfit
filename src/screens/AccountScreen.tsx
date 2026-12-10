import { useState } from 'react'
import { Form, useActionData, useFetcher, useLoaderData, useNavigate, useNavigation } from 'react-router'
import { ACCOUNT_INTENTS, type AccountActionData, type AccountData } from '../app/accountRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { useT } from '../hooks/useLanguage'
import { useSyncStatus } from '../hooks/useSyncStatus'
import styles from './AccountScreen.module.css'
import { CheckEmailStep } from './account/CheckEmailStep'
import { DeleteAccountDialog } from './account/DeleteAccountDialog'
import { LinkConfirmDialog } from './account/LinkConfirmDialog'
import { SignedInView } from './account/SignedInView'
import { SignInForm } from './account/SignInForm'
import { SignOutDialog } from './account/SignOutDialog'

/** /account (auth spec AC3-AC9, AC20-AC24, AC27). */
export function AccountScreen() {
  const { auth, inProgress, error: loadError, confirmEmail, localData } = useLoaderData<AccountData>()
  const actionData = useActionData<AccountActionData>()
  const navigation = useNavigation()
  const navigate = useNavigate()
  const t = useT()
  const errorText = t.account.errors
  const { pending } = useSyncStatus()
  const signOutFetcher = useFetcher()
  const deleteFetcher = useFetcher<AccountActionData>()
  const confirmFetcher = useFetcher<AccountActionData>()
  const cancelFetcher = useFetcher()
  const [dialog, setDialog] = useState<'sign-out' | 'delete' | null>(null)

  const submittingIntent = navigation.formData?.get('intent')
  const busy = (intent: string) => navigation.state === 'submitting' && submittingIntent === intent
  // AC18: while the link still waits, "Sign in" failures show in its dialog.
  const confirmError = confirmFetcher.state === 'idle' ? (confirmFetcher.data?.error ?? null) : null
  const confirming = confirmEmail !== null && cancelFetcher.state === 'idle'
  const error = actionData?.error ?? (confirming ? null : confirmError) ?? loadError
  const downloadFailed = error === 'download-failed'
  // A signed-in user sees only the download failure; the others belong to signing in.
  const shownError = auth.status === 'signed-in' && !downloadFailed ? null : error

  let body
  let actions
  if (auth.status === 'signed-in') {
    body = <SignedInView email={auth.email} onDelete={() => setDialog('delete')} />
    actions = (
      <Button variant="secondary" onClick={() => setDialog('sign-out')}>
        {t.account.signOut}
      </Button>
    )
  } else if (inProgress) {
    body = <p>{t.account.blocked}</p>
    actions = <Button onClick={() => navigate('/workout')}>{t.common.resumeWorkout}</Button>
  } else if (actionData?.step === 'sent' && actionData.email) {
    // Email link spec AC1: the link finishes sign-in, so this step has no primary action.
    body = <CheckEmailStep email={actionData.email} />
  } else {
    body = (
      <>
        <p>{t.account.intro}</p>
        <SignInForm email={actionData?.email ?? ''} busy={busy(ACCOUNT_INTENTS.sendEmail)} />
      </>
    )
    actions = (
      <Form method="post" className={styles.form}>
        <input type="hidden" name="intent" value={ACCOUNT_INTENTS.google} />
        <Button type="submit" busy={busy(ACCOUNT_INTENTS.google)}>
          {t.account.google}
        </Button>
      </Form>
    )
  }

  const deleteError = deleteFetcher.state === 'idle' && deleteFetcher.data?.error ? errorText[deleteFetcher.data.error] : null

  return (
    <Screen actions={actions}>
      <ScreenHeader title={t.account.title} backTo="/" />
      {shownError && (
        <div role="alert" className={styles.alert}>
          <p>{errorText[shownError]}</p>
          {downloadFailed && (
            <Form method="post" className={styles.form}>
              <input type="hidden" name="intent" value={ACCOUNT_INTENTS.retryDownload} />
              <Button type="submit" variant="secondary" busy={busy(ACCOUNT_INTENTS.retryDownload)}>
                {t.common.tryAgain}
              </Button>
            </Form>
          )}
        </div>
      )}
      {body}
      {confirming && (
        <LinkConfirmDialog
          email={confirmEmail}
          localData={localData}
          busy={confirmFetcher.state !== 'idle'}
          error={confirmError ? errorText[confirmError] : null}
          onConfirm={() => void confirmFetcher.submit({ intent: ACCOUNT_INTENTS.confirmLink }, { method: 'post' })}
          onCancel={() => void cancelFetcher.submit({ intent: ACCOUNT_INTENTS.cancelLink }, { method: 'post' })}
        />
      )}
      {dialog === 'sign-out' && (
        <SignOutDialog
          unsynced={pending > 0}
          busy={signOutFetcher.state !== 'idle'}
          onConfirm={() => void signOutFetcher.submit({ intent: ACCOUNT_INTENTS.signOut }, { method: 'post' })}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog === 'delete' && (
        <DeleteAccountDialog
          busy={deleteFetcher.state !== 'idle'}
          error={deleteError}
          onConfirm={() => void deleteFetcher.submit({ intent: ACCOUNT_INTENTS.deleteAccount }, { method: 'post' })}
          onCancel={() => setDialog(null)}
        />
      )}
    </Screen>
  )
}
