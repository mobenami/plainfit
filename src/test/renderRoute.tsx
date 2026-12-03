import { act, render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'
import { routes } from '../app/router'
import { catalog } from '../data/catalog'
import { saveOnboarding } from '../data/onboardingRepository'
import { assignProgram, type PlacementResults } from '../domain/placement'

/** Renders the real route tree (loaders, actions, IndexedDB) at `path`. */
export function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const user = userEvent.setup()
  render(<RouterProvider router={router} />)
  return { router, user }
}

/** Fakes only setInterval and Date, so IndexedDB (setTimeout-based) still runs. */
export function useTimerClock() {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-03T09:00:00.000Z'))
}

export const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))

export async function setStepper(user: UserEvent, label: string, value: number) {
  const input = screen.getByRole('spinbutton', { name: label })
  await user.clear(input)
  if (value !== 0) await user.type(input, String(value))
}

/** Answers the push-ups step and lands on the squats step. */
export async function completePushUps(user: UserEvent, pushUps: number) {
  await screen.findByRole('heading', { name: 'Push-ups' })
  await setStepper(user, 'Push-ups done', pushUps)
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByRole('heading', { name: 'Squats in 60 seconds' })
}

/** Runs the squat countdown to the end, enters the count, lands on the plank step. */
export async function completeSquats(user: UserEvent, squats: number) {
  await user.click(screen.getByRole('button', { name: 'Start timer' }))
  advance(60_000)
  await setStepper(user, 'Squats done', squats)
  await user.click(screen.getByRole('button', { name: 'Next' }))
  await screen.findByRole('heading', { name: 'Plank hold' })
}

/** Times a plank of `seconds` and stops, leaving "See my program" on screen. */
export async function timePlank(user: UserEvent, seconds: number) {
  await user.click(screen.getByRole('button', { name: 'Start' }))
  advance(seconds * 1000)
  await user.click(screen.getByRole('button', { name: 'Stop' }))
}

/** Sets up an already-onboarded device. */
export async function seedProgram(results: PlacementResults) {
  await saveOnboarding({
    results,
    assignment: assignProgram(results, catalog),
    now: new Date('2026-12-03T09:00:00.000Z'),
  })
}
