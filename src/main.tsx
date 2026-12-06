import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { prepareSync, startSync } from './sync/startSync'
import './styles/tokens.css'
import './styles/global.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root element missing from index.html')

// Before the first route loads: a session that ended elsewhere leaves no data
// behind (auth spec AC24). Local only, so it's instant and works offline.
await prepareSync()
startSync()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
