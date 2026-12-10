import { RouterProvider } from 'react-router'
import { useLanguageWiring } from '../hooks/useLanguageWiring'
import { useSyncEvents } from '../hooks/useSyncEvents'
import { router as defaultRouter } from './router'

export function App({ router = defaultRouter }: { router?: typeof defaultRouter }) {
  useSyncEvents(router)
  useLanguageWiring(router)
  return <RouterProvider router={router} />
}
