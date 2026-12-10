import { useState, type ReactNode } from 'react'
import { useT } from '../hooks/useLanguage'
import { chooseLanguage } from '../i18n/initLanguage'
import styles from './LanguageButton.module.css'

/**
 * The top row of Home and the onboarding intro: `children` (the screen's h1) at
 * the start and the language button at the end (Hebrew language support spec
 * AC5-AC8, UI contract). The button names the other language in that language
 * ("עברית" / "English"); one tap switches the whole app. If saving the choice
 * fails, the switch still holds for this session and an alert says so (AC27).
 */
export function LanguageButton({ children }: { children?: ReactNode }) {
  const t = useT()
  const { label, language } = t.language.switchTo
  const [failed, setFailed] = useState(false)

  const choose = async () => {
    setFailed((await chooseLanguage(language)) === 'save-failed')
  }

  return (
    <div className={styles.bar}>
      <div className={styles.row}>
        {children}
        <button type="button" className={styles.button} onClick={() => void choose()}>
          <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
          <span lang={language}>{label}</span>
        </button>
      </div>
      {failed && (
        <p role="alert" className={styles.alert}>
          {t.language.saveFailed}
        </p>
      )}
    </div>
  )
}
