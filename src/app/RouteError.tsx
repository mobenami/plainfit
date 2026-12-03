import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import styles from './RouteError.module.css'

/** Shown when local data can't be read. Never shows the raw error. */
export function RouteError() {
  return (
    <Screen
      actions={
        <Button type="button" onClick={() => window.location.reload()}>
          Reload
        </Button>
      }
    >
      <h1 className={styles.title}>PlainFit</h1>
      <p role="alert" className={styles.alert}>
        Couldn&apos;t load your data on this device. Reload to try again.
      </p>
    </Screen>
  )
}
