import { RouterProvider } from 'react-router'
import { useSyncEvents } from '../hooks/useSyncEvents'
import { router as defaultRouter } from './router'

export function App({ router = defaultRouter }: { router?: typeof defaultRouter }) {
  useSyncEvents(router)
  return <RouterProvider router={router} />
}
