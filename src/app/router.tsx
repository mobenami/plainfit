import { createBrowserRouter, type RouteObject } from 'react-router'
import { AccountScreen } from '../screens/AccountScreen'
import { ExerciseTestScreen } from '../screens/ExerciseTestScreen'
import { ExerciseTypesScreen } from '../screens/ExerciseTypesScreen'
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
import { exercisesAction, exercisesLoader } from './exercisesRoute'
import { ExercisesLayout } from './ExercisesLayout'
import { historyLoader, historyWorkoutLoader } from './historyRoute'
import { homeAction, homeLoader, onboardingAction, requireNoProgramLoader, resultLoader } from './loaders'
import { OnboardingLayout } from './OnboardingLayout'
import { RetestLayout } from './RetestLayout'
import {
  retestAction,
  retestLoader,
  retestResultLoader,
  retestStepLoader,
  retestStepShouldRevalidate,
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
        // Any step can be the last one and submit (exercise types plan, decision 7).
        id: 'retest',
        path: '/retest',
        loader: retestLoader,
        element: <RetestLayout />,
        children: [
          { index: true, element: <RetestIntroScreen /> },
          {
            path: 'push-ups',
            loader: retestStepLoader,
            action: retestAction,
            shouldRevalidate: retestStepShouldRevalidate,
            element: <PushUpsScreen basePath="/retest" submitLabel="seeMyResults" />,
          },
          {
            path: 'squats',
            loader: retestStepLoader,
            action: retestAction,
            shouldRevalidate: retestStepShouldRevalidate,
            element: <SquatsScreen basePath="/retest" submitLabel="seeMyResults" />,
          },
          {
            path: 'plank',
            loader: retestStepLoader,
            action: retestAction,
            shouldRevalidate: retestStepShouldRevalidate,
            element: <PlankScreen basePath="/retest" submitLabel="seeMyResults" />,
          },
        ],
      },
      {
        // Change exercise types later (exercise types spec AC15-AC20).
        id: 'exercises',
        path: '/exercises',
        loader: exercisesLoader,
        element: <ExercisesLayout />,
        children: [
          { index: true, action: exercisesAction, element: <ExerciseTypesScreen mode="settings" /> },
          {
            path: 'push-ups',
            action: exercisesAction,
            element: <PushUpsScreen basePath="/exercises" submitLabel="save" saveError="exercises" />,
          },
          {
            path: 'squats',
            action: exercisesAction,
            element: <SquatsScreen basePath="/exercises" submitLabel="save" saveError="exercises" />,
          },
          {
            path: 'plank',
            action: exercisesAction,
            element: <PlankScreen basePath="/exercises" submitLabel="save" saveError="exercises" />,
          },
          {
            // A picked exercise's max test (choose individual exercises spec AC8).
            path: 'test/:exercise',
            action: exercisesAction,
            element: <ExerciseTestScreen basePath="/exercises" submitLabel="save" saveError="exercises" />,
          },
        ],
      },
      { path: '/onboarding/result', loader: resultLoader, element: <PlacementResultScreen /> },
      {
        id: 'onboarding',
        path: '/onboarding',
        loader: requireNoProgramLoader,
        element: <OnboardingLayout selectionPath="/onboarding/exercises" />,
        children: [
          { index: true, element: <OnboardingIntroScreen /> },
          { path: 'exercises', action: onboardingAction, element: <ExerciseTypesScreen mode="onboarding" /> },
          { path: 'push-ups', action: onboardingAction, element: <PushUpsScreen /> },
          { path: 'squats', action: onboardingAction, element: <SquatsScreen /> },
          { path: 'plank', action: onboardingAction, element: <PlankScreen /> },
          { path: 'test/:exercise', action: onboardingAction, element: <ExerciseTestScreen /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes)
