import { act, cleanup, screen, waitFor } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from '../data/catalog'
import { db } from '../data/db'
import { getExerciseTypes } from '../data/exerciseTypesRepository'
import { getSavedProgram, saveOnboarding } from '../data/onboardingRepository'
import { startSession } from '../data/workoutRepository'
import { ALL_TYPES, type ExerciseType } from '../domain/exerciseTypes'
import { assignProgram, type PlacementResults } from '../domain/placement'
import { completePushUps, renderRoute, seedProgram, setStepper, timePlank, useTimerClock } from '../test/renderRoute'

vi.mock('../platform/feedback', () => ({ playTone: vi.fn(), vibrate: vi.fn(), unlockAudio: vi.fn() }))
vi.mock('../data/exerciseTypesRepository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../data/exerciseTypesRepository')>()
  return { ...actual, saveExerciseTypes: vi.fn(actual.saveExerciseTypes) }
})

afterEach(() => {
  vi.useRealTimers()
})

const LABELS = ['Push', 'Shoulders', 'Squat', 'Hips', 'Calves', 'Pull', 'Plank', 'Front core', 'Side plank', 'Finishers']
const path = (router: { state: { location: { pathname: string } } }) => router.state.location.pathname
const checkbox = (name: string) => screen.getByRole('checkbox', { name })
const NONE: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }

/** Unchecks every type, then checks `names`. */
async function choose(user: UserEvent, names: string[]) {
  for (const label of LABELS) {
    const box = checkbox(label)
    const want = names.includes(label)
    if ((box as HTMLInputElement).checked !== want) await user.click(box)
  }
}

async function seedWith(results: PlacementResults, types: ExerciseType[]) {
  await saveOnboarding({ results, assignment: assignProgram(results, catalog, types), now: new Date('2026-12-03T09:00:00.000Z'), types })
}

describe('choosing exercise types in onboarding (exercise types spec AC1-AC6)', () => {
  it('AC1: the intro links to the exercises screen, all ten types checked in order', async () => {
    const { user, router } = renderRoute('/onboarding')
    await user.click(await screen.findByRole('link', { name: 'Choose exercise types' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Choose your exercises' })).toBeInTheDocument()
    expect(path(router)).toBe('/onboarding/exercises')
    expect(screen.getByText('Your workouts include only the types you pick. You can change this later.')).toBeInTheDocument()
    // The ten types, then the Equipment section's checkbox (pull-up bar spec AC5).
    expect(screen.getAllByRole('checkbox').map((c) => c.getAttribute('aria-label') ?? c.closest('label')?.textContent)).toEqual([
      ...LABELS,
      'Pull-up bar',
    ])
    for (const label of LABELS) expect(checkbox(label)).toBeChecked()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/onboarding')
  })

  it('AC2: no type, or only Finishers, shows the alert and does not move on; it hides once valid', async () => {
    const { user, router } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Finishers'])
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise type besides Finishers.')
    expect(path(router)).toBe('/onboarding/exercises')
    expect(checkbox('Finishers')).toBeChecked()
    expect(await db.userPrograms.count()).toBe(0)

    await user.click(checkbox('Finishers'))
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise type besides Finishers.')
    await user.click(checkbox('Pull'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('AC3-AC5, AC9: Push and Plank run push-ups then plank, Back keeps the choice, the result lists only those tests', async () => {
    useTimerClock()
    const { user, router } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Push', 'Plank', 'Pull'])
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Push-ups' })
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/onboarding/exercises')

    // Back to the exercises screen keeps the checkboxes.
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    expect(checkbox('Push')).toBeChecked()
    expect(checkbox('Squat')).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Next' }))

    await screen.findByRole('heading', { name: 'Push-ups' })
    await setStepper(user, 'Push-ups done', 14)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { name: 'Plank hold' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/onboarding/push-ups')
    await timePlank(user, 45)
    await user.click(screen.getByRole('button', { name: 'See my program' }))

    expect(await screen.findByRole('heading', { name: 'Intermediate Full Body' })).toBeInTheDocument()
    expect(path(router)).toBe('/onboarding/result')
    expect(screen.getByText('Push-ups: 14')).toBeInTheDocument()
    expect(screen.getByText('Plank: 45 s')).toBeInTheDocument()
    expect(screen.queryByText(/Squats in 60 s/)).not.toBeInTheDocument()

    const saved = await getSavedProgram()
    expect(saved?.exerciseTypes).toEqual(['push', 'pull', 'plank'])
    expect(saved?.placementResult).toEqual({ pushUpsMax: 14, squats60s: null, plankSec: 45 })
    expect(saved?.chainLevels.map((c) => c.chain).toSorted()).toEqual(['plank', 'pull', 'push'])
  })

  it('AC4, AC7, AC9: only Pull submits from the exercises screen, beginner, no results list', async () => {
    const { user } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Pull'])
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(await screen.findByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument()
    expect(screen.queryByText(/Push-ups:/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Superman')).toHaveLength(2)
    expect((await getSavedProgram())?.exerciseTypes).toEqual(['pull'])
  })

  it('AC1, AC6: "Start placement test" after choosing types runs all three tests, Back to the intro', async () => {
    const { user } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Plank'])
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await user.click(await screen.findByRole('button', { name: 'Start placement test' }))
    await screen.findByRole('heading', { name: 'Push-ups' })
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/onboarding')
    await completePushUps(user, 10)
  })

  it('AC6: a test step for a type unchecked in this visit redirects to the intro', async () => {
    const { user, router } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Plank'])
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Plank hold' })
    await act(() => router.navigate('/onboarding/push-ups'))
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(router)).toBe('/onboarding')
  })

  it('redirects /onboarding/exercises home with a program', async () => {
    await seedProgram({ pushUpsMax: 3, squats60s: 25, plankSec: 40 })
    const { router } = renderRoute('/onboarding/exercises')
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(path(router)).toBe('/')
  })
})

describe('/exercises (exercise types spec AC15-AC21, AC27)', () => {
  const INTERMEDIATE = { pushUpsMax: 14, squats60s: 30, plankSec: 45 }

  it('AC15, AC16: home links to it; unchecking Push saves in one step and adapts the next workout', async () => {
    await seedProgram(INTERMEDIATE)
    const { user, router } = renderRoute('/')
    await user.click(await screen.findByRole('link', { name: 'Exercises' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Your exercises' })).toBeInTheDocument()
    expect(
      screen.getByText('Your workouts include only the types you pick. Changes apply from your next workout.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/')
    for (const label of LABELS) expect(checkbox(label)).toBeChecked()

    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(screen.getByText('Push-up')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Exercises' }))
    await screen.findByRole('heading', { name: 'Your exercises' })

    await user.click(checkbox('Push'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(path(router)).toBe('/')
    expect(screen.queryByText('Push-up')).not.toBeInTheDocument()
    expect(await getExerciseTypes()).toEqual(ALL_TYPES.filter((t) => t !== 'push'))
    expect((await getSavedProgram())?.program.slug).toBe('intermediate_3x')
  })

  it('AC17: checking Push with no level runs the push-ups test under /exercises, then saves with "Save"', async () => {
    useTimerClock()
    await seedWith({ ...INTERMEDIATE, pushUpsMax: null }, ALL_TYPES.filter((t) => t !== 'push'))
    const { user, router } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    expect(checkbox('Push')).not.toBeChecked()
    await user.click(checkbox('Push'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Push-ups' })
    expect(path(router)).toBe('/exercises/push-ups')
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/exercises')
    await setStepper(user, 'Push-ups done', 14)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(path(router)).toBe('/')
    expect(await db.userChainLevels.get('push')).toMatchObject({ level: 4 })
    expect((await getSavedProgram())?.program.slug).toBe('intermediate_3x')
  })

  it('AC18: checking Push again after unchecking it saves with no test', async () => {
    await seedProgram(INTERMEDIATE)
    const { saveExerciseTypes } = await import('../data/exerciseTypesRepository')
    await saveExerciseTypes({ equipment: [], types: ALL_TYPES.filter((t) => t !== 'push'), tests: [], results: NONE, now: new Date() })
    const { user } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(checkbox('Push'))
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(await getExerciseTypes()).toEqual(ALL_TYPES)
  })

  it('AC17: a test step under /exercises opened directly returns to /exercises', async () => {
    await seedProgram(INTERMEDIATE)
    const { router } = renderRoute('/exercises/push-ups')
    await screen.findByRole('heading', { name: 'Your exercises' })
    expect(path(router)).toBe('/exercises')
  })

  it('AC20: a failed save keeps the checkboxes and offers "Try again"; nothing changes', async () => {
    const { saveExerciseTypes } = await import('../data/exerciseTypesRepository')
    vi.mocked(saveExerciseTypes).mockRejectedValueOnce(new Error('disk full'))
    await seedProgram(INTERMEDIATE)
    const { user, router } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(checkbox('Push'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save your exercises on this device. Try again.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(checkbox('Push')).not.toBeChecked()
    expect(path(router)).toBe('/exercises')
    expect(await getExerciseTypes()).toEqual(ALL_TYPES)
  })

  it('AC21: saving is allowed with a workout in progress, which keeps its plan', async () => {
    await seedProgram(INTERMEDIATE)
    const id = await startSession(new Date())
    const plan = (await db.workoutSessions.get(id))?.plan
    const { user } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(checkbox('Push'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(async () => expect(await getExerciseTypes()).not.toContain('push'))
    expect((await db.workoutSessions.get(id))?.plan).toEqual(plan)
  })

  it('redirects to onboarding without a program', async () => {
    const { router } = renderRoute('/exercises')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(router)).toBe('/onboarding')
  })
})

describe('the pull-up bar option (pull-up bar spec AC5-AC8)', () => {
  const ADVANCED = { pushUpsMax: 30, squats60s: 50, plankSec: 100 }
  const bar = () => checkbox('Pull-up bar')

  it('AC5, AC6: onboarding shows the Equipment section, unchecked', async () => {
    renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { level: 1, name: 'Choose your exercises' })
    expect(screen.getByRole('heading', { level: 2, name: 'Equipment' })).toBeInTheDocument()
    expect(screen.getByText('Check what you have at home.')).toBeInTheDocument()
    expect(bar()).not.toBeChecked()
  })

  it('AC7: only the bar checked is not a valid selection', async () => {
    const { user, router } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, [])
    await user.click(bar())
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one exercise type besides Finishers.')
    expect(path(router)).toBe('/onboarding/exercises')
  })

  it('AC7: the bar adds no test; with only Pull it submits from the screen and is saved', async () => {
    const { user } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Pull'])
    await user.click(bar())
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    await screen.findByRole('heading', { name: 'Beginner Full Body' })
    expect((await getSavedProgram())?.equipment).toEqual(['pull_up_bar'])
  })

  it('carries the bar through the test steps to the onboarding save', async () => {
    const { user } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Push', 'Pull'])
    await user.click(bar())
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { name: 'Push-ups' })
    await setStepper(user, 'Push-ups done', 14)
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    await screen.findByRole('heading', { name: /Full Body/ })
    expect((await getSavedProgram())?.equipment).toEqual(['pull_up_bar'])
  })

  it('AC8: on /exercises, checking only the bar saves in one step, opens home and stays checked', async () => {
    await seedProgram(ADVANCED)
    const { user, router } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    expect(bar()).not.toBeChecked()
    await user.click(bar())
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(path(router)).toBe('/')
    expect((await getSavedProgram())?.equipment).toEqual(['pull_up_bar'])
    expect((await getSavedProgram())?.program.slug).toBe('advanced_3x')
    cleanup()
    renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    expect(bar()).toBeChecked()
  })

  it('AC8: a failed save keeps the bar checked and changes nothing', async () => {
    const { saveExerciseTypes } = await import('../data/exerciseTypesRepository')
    vi.mocked(saveExerciseTypes).mockRejectedValueOnce(new Error('disk full'))
    await seedProgram(ADVANCED)
    const { user } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(bar())
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save your exercises on this device. Try again.")
    expect(bar()).toBeChecked()
    expect((await getSavedProgram())?.equipment).toEqual([])
  })

  it('AC12: home shows Table Inverted Row for stored Pull 7 without the bar, Negative Pull-up with it', async () => {
    await seedProgram(ADVANCED)
    await db.userChainLevels.put({ chain: 'pull', level: 7, updatedAt: '2026-12-03T09:00:00.000Z' })
    renderRoute('/')
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(screen.getByText('Table Inverted Row')).toBeInTheDocument()
    cleanup()
    const { saveExerciseTypes } = await import('../data/exerciseTypesRepository')
    await saveExerciseTypes({ equipment: ['pull_up_bar'], types: [...ALL_TYPES], tests: [], results: NONE, now: new Date() })
    renderRoute('/')
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(screen.getByText('Negative Pull-up')).toBeInTheDocument()
  })
})

describe('retest with a selection (exercise types spec AC23-AC26)', () => {
  function fakeToday(iso: string) {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(iso))
  }

  it('AC24: Push and Plank: the home prompt and intro copy adapt, and the retest starts with push-ups', async () => {
    await seedWith({ pushUpsMax: 3, squats60s: null, plankSec: 25 }, ['push', 'plank'])
    fakeToday('2026-12-31T12:00:00.000Z')
    const { user } = renderRoute('/')
    expect(
      await screen.findByText("Two quick tests check that your program still fits. Your levels won't go down."),
    ).toBeInTheDocument()
    cleanup()

    renderRoute('/retest')
    expect(
      await screen.findByText('Tests for the exercise types you train: push-ups and a plank hold.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start retest' }))
    expect(await screen.findByRole('heading', { name: 'Push-ups' })).toBeInTheDocument()
  })

  it('AC24: one tested type: the singular prompt', async () => {
    await seedWith({ pushUpsMax: null, squats60s: 25, plankSec: null }, ['squat'])
    fakeToday('2026-12-31T12:00:00.000Z')
    renderRoute('/')
    expect(
      await screen.findByText("A quick test checks that your program still fits. Your levels won't go down."),
    ).toBeInTheDocument()
  })

  it('AC23: a push-ups-only retest submits from push-ups; a workout started meanwhile shows the blocked alert', async () => {
    await seedWith({ pushUpsMax: 3, squats60s: null, plankSec: null }, ['push', 'pull'])
    const { user, router } = renderRoute('/retest/push-ups')
    await screen.findByRole('heading', { name: 'Push-ups' })
    await setStepper(user, 'Push-ups done', 14)
    // Another tab starts a workout before "See my results".
    await startSession(new Date())
    await user.click(screen.getByRole('button', { name: 'See my results' }))
    expect(await screen.findByText('Finish or end your workout first. Then you can retake the test.')).toBeInTheDocument()
    expect(path(router)).toBe('/retest/push-ups')
    expect(screen.getByRole('spinbutton', { name: 'Push-ups done' })).toHaveValue(14)
  })

  it('AC23: a step for an unselected type returns to the retest intro', async () => {
    await seedWith({ pushUpsMax: 3, squats60s: null, plankSec: 25 }, ['push', 'plank'])
    const { router } = renderRoute('/retest/squats')
    await screen.findByRole('button', { name: 'Start retest' })
    expect(path(router)).toBe('/retest')
  })

  it('AC26: no tested type: no prompt, no history link, and /retest redirects home', async () => {
    await seedWith(NONE, ['pull'])
    fakeToday('2026-12-31T12:00:00.000Z')
    renderRoute('/')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(screen.queryByRole('heading', { name: 'Time for a placement retest' })).not.toBeInTheDocument()
    cleanup()

    renderRoute('/history')
    await screen.findByText('No workouts yet. Start your first one.')
    expect(screen.queryByRole('link', { name: 'Retake placement test' })).not.toBeInTheDocument()
    cleanup()

    const { router } = renderRoute('/retest')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(path(router)).toBe('/')
  })
})
