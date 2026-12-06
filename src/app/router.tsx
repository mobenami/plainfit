import { createBrowserRouter, type RouteObject } from 'react-router'
import { AccountScreen } from '../screens/AccountScreen'
import { HistoryScreen } from '../screens/HistoryScreen'
import { HistoryWorkoutScreen } from '../screens/HistoryWorkoutScreen'
import { HomeScreen } from '../screens/HomeScreen'
import { OnboardingIntroScreen } from '../screens/OnboardingIntroScreen'
import { PlacementResultScreen } from '../screens/PlacementResultScreen'
import { PlankScreen } from '../screens/PlankScreen'
import { PushUpsScreen } from '../screens/PushUpsScreen'
import { RetestIntroScreen } from '../screens/RetestIntroScreen'
import { RetestResultScreen } from '../screens/RetestResultScreen'
import { SquatsScreen } from '../screens/SquatsScreen'
import { WorkoutScreen } from '../screens/WorkoutScreen'
import { WorkoutSummaryScreen } from '../screens/WorkoutSummaryScreen'
import { accountAction, accountLoader } from './accountRoute'
import { historyLoader, historyWorkoutLoader } from './historyRoute'
import { homeAction, homeLoader, plankAction, requireNoProgramLoader, resultLoader } from './loaders'
import { OnboardingLayout } from './OnboardingLayout'
import {
  retestAction,
  retestLoader,
  retestPlankShouldRevalidate,
  retestResultLoader,
  retestStepLoader,
} from './retestRoute'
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
      // Works with or without a program: a returning user signs in before onboarding (auth spec AC2, AC3).
      { path: '/account', loader: accountLoader, action: accountAction, element: <AccountScreen /> },
      { path: '/retest/result', loader: retestResultLoader, element: <RetestResultScreen /> },
      {
        // The retest reuses onboarding's steps and in-memory draft (retest spec AC4).
        id: 'retest',
        path: '/retest',
        loader: retestLoader,
        element: <OnboardingLayout />,
        children: [
          { index: true, element: <RetestIntroScreen /> },
          { path: 'push-ups', loader: retestStepLoader, element: <PushUpsScreen basePath="/retest" /> },
          { path: 'squats', loader: retestStepLoader, element: <SquatsScreen basePath="/retest" /> },
          {
            path: 'plank',
            loader: retestStepLoader,
            action: retestAction,
            shouldRevalidate: retestPlankShouldRevalidate,
            element: <PlankScreen basePath="/retest" submitLabel="See my results" />,
          },
        ],
      },
      { path: '/onboarding/result', loader: resultLoader, element: <PlacementResultScreen /> },
      {
        id: 'onboarding',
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
