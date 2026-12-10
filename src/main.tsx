import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { initLanguage } from './i18n/initLanguage'
import { prepareSync, startSync } from './sync/startSync'
import './styles/tokens.css'
import './styles/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root element missing from index.html')

// Before the first route loads: a session that ended elsewhere leaves no data
// behind (auth spec AC24). Local only, so it's instant and works offline.
try {
  await prepareSync()
} catch (error) {
  // IndexedDB can't be opened (private mode, storage full, a blocked upgrade).
  // Render anyway: every route loader then fails the same way and shows the
  // shared "Couldn't load your data on this device" state (AC28).
  if (!(error instanceof Error)) throw error
}
// The language before the first render, so nothing flashes in the other one
// (Hebrew language support plan, "Boot"). Falls back to the browser's language
// if IndexedDB can't open.
await initLanguage()
startSync()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
