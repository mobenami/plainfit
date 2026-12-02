import { createBrowserRouter } from 'react-router'
import { HomeScreen } from '../screens/HomeScreen'

// All routes live here. Add a screen in src/screens/ and register it below.
export const routes = [{ path: '/', element: <HomeScreen /> }]

export const router = createBrowserRouter(routes)
