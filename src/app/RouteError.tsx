import { Button } from '../components/Button'
import { Screen } from '../components/Screen'
import { useT } from '../hooks/useLanguage'
import styles from './RouteError.module.css'

/** Shown when local data can't be read. Never shows the raw error. */
export function RouteError() {
  const t = useT()
  return (
    <Screen
      actions={
        <Button type="button" onClick={() => window.location.reload()}>
          {t.common.reload}
        </Button>
      }
    >
      <h1 className={styles.title}>PlainFit</h1>
      <p role="alert" className={styles.alert}>
        {t.common.loadFailed}
      </p>
    </Screen>
  )
}
