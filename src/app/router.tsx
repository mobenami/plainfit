import { createBrowserRouter, type RouteObject } from 'react-router'
import { HistoryScreen } from '../screens/HistoryScreen'
import { HistoryWorkoutScreen } from '../screens/HistoryWorkoutScreen'
import { HomeScreen } from '../screens/HomeScreen'
import { OnboardingIntroScreen } from '../screens/OnboardingIntroScreen'
import { PlacementResultScreen } from '../screens/PlacementResultScreen'
import { PlankScreen } from '../screens/PlankScreen'
import { PushUpsScreen } from '../screens/PushUpsScreen'
import { SquatsScreen } from '../screens/SquatsScreen'
import { WorkoutScreen } from '../screens/WorkoutScreen'
import { WorkoutSummaryScreen } from '../screens/WorkoutSummaryScreen'
import { historyLoader, historyWorkoutLoader } from './historyRoute'
import { homeAction, homeLoader, plankAction, requireNoProgramLoader, resultLoader } from './loaders'
import { OnboardingLayout } from './OnboardingLayout'
import { RouteError } from './RouteError'
import { summaryLoader, workoutAction, workoutLoader } from './workoutRoute'

// All routes live here. Add a screen in src/screens/ and register it below.
export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    // Local data loads fast; render an empty frame meanwhile, never a spinner.
    hydrateFallbackElement: <main />,
    children: [
      { path: '/', loader: homeLoader, action: homeAction, element: <HomeScreen /> },
      { path: '/workout', loader: workoutLoader, action: workoutAction, element: <WorkoutScreen /> },
      { path: '/workout/summary', loader: summaryLoader, element: <WorkoutSummaryScreen /> },
      { path: '/history', loader: historyLoader, element: <HistoryScreen /> },
      { path: '/history/:id', loader: historyWorkoutLoader, element: <HistoryWorkoutScreen /> },
      { path: '/onboarding/result', loader: resultLoader, element: <PlacementResultScreen /> },
      {
        path: '/onboarding',
        loader: requireNoProgramLoader,
        element: <OnboardingLayout />,
        children: [
          { index: true, element: <OnboardingIntroScreen /> },
          { path: 'push-ups', element: <PushUpsScreen /> },
          { path: 'squats', element: <SquatsScreen /> },
          { path: 'plank', action: plankAction, element: <PlankScreen /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
