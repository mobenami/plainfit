import { useState } from 'react'
import { Form, useActionData, useFetcher, useLoaderData, useNavigate, useNavigation } from 'react-router'
import { ACCOUNT_INTENTS, type AccountActionData, type AccountData } from '../app/accountRoute'
import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { ScreenHeader } from '../components/ScreenHeader'
import { useSyncStatus } from '../hooks/useSyncStatus'
import styles from './AccountScreen.module.css'
import { CheckEmailStep } from './account/CheckEmailStep'
import { DeleteAccountDialog } from './account/DeleteAccountDialog'
import { LinkConfirmDialog } from './account/LinkConfirmDialog'
import { ERROR_TEXT } from './account/messages'
import { SignedInView } from './account/SignedInView'
import { SignInForm } from './account/SignInForm'
import { SignOutDialog } from './account/SignOutDialog'

/** /account (auth spec AC3-AC9, AC20-AC24, AC27). */
export function AccountScreen() {
  const { auth, inProgress, error: loadError, confirmEmail, localData } = useLoaderData<AccountData>()
  const actionData = useActionData<AccountActionData>()
  const navigation = useNavigation()
  const navigate = useNavigate()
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
        Sign out
      </Button>
    )
  } else if (inProgress) {
    body = <p>Finish or end your workout first. Then you can sign in.</p>
    actions = <Button onClick={() => navigate('/workout')}>Resume workout</Button>
  } else if (actionData?.step === 'sent' && actionData.email) {
    // Email link spec AC1: the link finishes sign-in, so this step has no primary action.
    body = <CheckEmailStep email={actionData.email} />
  } else {
    body = (
      <>
        <p>Sign in to back up your workouts and use them on your other devices. PlainFit works without an account.</p>
        <SignInForm email={actionData?.email ?? ''} busy={busy(ACCOUNT_INTENTS.sendEmail)} />
      </>
    )
    actions = (
      <Form method="post" className={styles.form}>
        <input type="hidden" name="intent" value={ACCOUNT_INTENTS.google} />
        <Button type="submit" busy={busy(ACCOUNT_INTENTS.google)}>
          Continue with Google
        </Button>
      </Form>
    )
  }

  const deleteError = deleteFetcher.state === 'idle' && deleteFetcher.data?.error ? ERROR_TEXT[deleteFetcher.data.error] : null

  return (
    <Screen actions={actions}>
      <ScreenHeader title="Account" backTo="/" />
      {shownError && (
        <div role="alert" className={styles.alert}>
          <p>{ERROR_TEXT[shownError]}</p>
          {downloadFailed && (
            <Form method="post" className={styles.form}>
              <input type="hidden" name="intent" value={ACCOUNT_INTENTS.retryDownload} />
              <Button type="submit" variant="secondary" busy={busy(ACCOUNT_INTENTS.retryDownload)}>
                Try again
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
          error={confirmError ? ERROR_TEXT[confirmError] : null}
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
