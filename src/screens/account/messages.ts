import type { AuthErrorKind } from '../../sync/authErrors'
import type { SyncStatus } from '../../sync/syncStatus'

/** Every message the account screen can show for a failure (auth spec UI contract). */
export const ERROR_TEXT: Record<AuthErrorKind, string> = {
  'invalid-email': 'Enter a valid email address.',
  'send-failed': "Couldn't send the email. Try again.",
  'too-many': 'Too many emails. Wait a few minutes and try again.',
  'code-failed': "That code didn't work. Check it, or send a new email.",
  'link-expired': 'This sign-in link has expired or was already used. Send a new email.',
  'link-other-device': 'Open the link on the device where you asked for it, or enter the code from the email there.',
  'google-failed': "Couldn't sign in with Google. Try again.",
  offline: "You're offline. Connect to the internet to sign in.",
  'download-failed': "Couldn't get your workouts from your account. Try again.",
  'delete-offline': "You're offline. Connect to the internet to delete your account.",
  'delete-failed': "Couldn't delete your account. Try again.",
}

export const STATUS_TEXT = {
  synced: 'All changes are synced.',
  syncing: 'Syncing…',
  offline: "You're offline. Changes are saved on this device and sync when you're back online.",
  failed: "Couldn't sync. Changes are saved on this device.",
} as const

/** AC21: which status line to show. Pending changes count as syncing (they go up within seconds). */
export function statusKind(status: SyncStatus, online: boolean): keyof typeof STATUS_TEXT {
  if (!online || status.state === 'offline') return 'offline'
  if (status.state === 'failed') return 'failed'
  if (status.state === 'syncing' || status.pending > 0) return 'syncing'
  return 'synced'
}
