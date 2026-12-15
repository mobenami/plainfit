import { act, cleanup, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalog } from '../data/catalog'
import { db } from '../data/db'
import { getExerciseTypes } from '../data/exerciseTypesRepository'
import { getSavedProgram, saveOnboarding } from '../data/onboardingRepository'
import { startSession } from '../data/workoutRepository'
import { ALL_TYPES, type ExerciseType } from '../domain/exerciseTypes'
import { assignProgram, type PlacementResults } from '../domain/placement'
import { completePushUps, completeSquats, renderRoute, seedProgram, setStepper, timePlank, useTimerClock } from '../test/renderRoute'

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
/** A type's group (choose individual exercises spec AC1). */
const group = (type: string) => screen.getByRole('group', { name: type })
/** A type's "Automatic" box: what the type checkbox was before picks. */
const automatic = (type: string) => within(group(type)).getByRole('checkbox', { name: 'Automatic' })
/** An exercise's box in its type's group. */
const pick = (type: string, exercise: string) => within(group(type)).getByRole('checkbox', { name: exercise })
const NONE: PlacementResults = { pushUpsMax: null, squats60s: null, plankSec: null }

/** Sets "Automatic" for `names` and leaves every other type out. */
async function choose(user: UserEvent, names: string[]) {
  for (const label of LABELS) {
    const box = automatic(label)
    const want = names.includes(label)
    if ((box as HTMLInputElement).checked !== want) await user.click(box)
  }
}

async function seedWith(results: PlacementResults, types: ExerciseType[]) {
  await saveOnboarding({ results, assignment: assignProgram(results, catalog, types), now: new Date('2026-12-03T09:00:00.000Z'), types })
}

describe('choosing exercise types in onboarding (exercise types spec AC1-AC6)', () => {
  it('AC1, AC2, AC6: the intro links to the exercises screen: ten groups in order, nothing checked', async () => {
    const { user, router } = renderRoute('/onboarding')
    await user.click(await screen.findByRole('link', { name: 'Choose exercise types' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Choose your exercises' })).toBeInTheDocument()
    expect(path(router)).toBe('/onboarding/exercises')
    expect(screen.getByText('Your workouts include only the exercises you pick. You can change this later.')).toBeInTheDocument()
    // Choose individual exercises spec AC1: one group per type, in order, each starting with "Automatic".
    expect(screen.getAllByRole('group').map((g) => g.querySelector('legend')?.textContent)).toEqual(LABELS)
    for (const label of LABELS) expect(automatic(label)).not.toBeChecked()
    // AC2: from the link, nothing is checked, not even an exercise.
    expect(screen.getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked)).toEqual([])
    // The Equipment section's checkbox comes last (pull-up bar spec AC5).
    expect(screen.getAllByRole('checkbox').at(-1)).toBe(checkbox('Pull-up bar'))
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/onboarding')
  })

  it('AC2: no type, or only Finishers, shows the alert and does not move on; it hides once valid', async () => {
    const { user, router } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await choose(user, ['Finishers'])
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise besides Finishers.')
    expect(path(router)).toBe('/onboarding/exercises')
    expect(automatic('Finishers')).toBeChecked()
    expect(await db.userPrograms.count()).toBe(0)

    await user.click(automatic('Finishers'))
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise besides Finishers.')
    await user.click(automatic('Pull'))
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
    expect(automatic('Push')).toBeChecked()
    expect(automatic('Squat')).not.toBeChecked()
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
      screen.getByText('Your workouts include only the exercises you pick. Changes apply from your next workout.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/')
    for (const label of LABELS) expect(automatic(label)).toBeChecked()

    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(screen.getByText('Push-up')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Exercises' }))
    await screen.findByRole('heading', { name: 'Your exercises' })

    await user.click(automatic('Push'))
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
    expect(automatic('Push')).not.toBeChecked()
    await user.click(automatic('Push'))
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
    await user.click(automatic('Push'))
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
    await user.click(automatic('Push'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save your exercises on this device. Try again.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(automatic('Push')).not.toBeChecked()
    expect(path(router)).toBe('/exercises')
    expect(await getExerciseTypes()).toEqual(ALL_TYPES)
  })

  it('AC21: saving is allowed with a workout in progress, which keeps its plan', async () => {
    await seedProgram(INTERMEDIATE)
    const id = await startSession(new Date())
    const plan = (await db.workoutSessions.get(id))?.plan
    const { user } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(automatic('Push'))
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
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose at least one exercise besides Finishers.')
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

  // Choose individual exercises spec AC23: a picked non-placement exercise never adds a test.
  it.each([
    ['Push picked as Knee Push-up, Squat Automatic: one test', ['knee_push_up'], "A quick test checks that your program still fits. Your levels won't go down."],
    ['Push picked as Push-up, Squat Automatic: two tests', ['push_up'], "Two quick tests check that your program still fits. Your levels won't go down."],
  ])('picks: %s', async (_name, picks, prompt) => {
    const results = { pushUpsMax: 3, squats60s: 25, plankSec: null }
    await saveOnboarding({
      results,
      assignment: assignProgram(results, catalog, ['push', 'squat', 'pull'], picks),
      now: new Date('2026-12-03T09:00:00.000Z'),
      types: ['push', 'squat', 'pull'],
      picks,
      exerciseResults: picks.includes('knee_push_up') ? { knee_push_up: 10 } : {},
    })
    fakeToday('2026-12-31T12:00:00.000Z')
    renderRoute('/')
    expect(await screen.findByText(prompt)).toBeInTheDocument()
  })

  it('picks: only non-placement picks and no Automatic tested type: no prompt and no retest', async () => {
    const results = { pushUpsMax: null, squats60s: null, plankSec: null }
    await saveOnboarding({
      results,
      assignment: assignProgram(results, catalog, ['push', 'pull'], ['knee_push_up']),
      now: new Date('2026-12-03T09:00:00.000Z'),
      types: ['push', 'pull'],
      picks: ['knee_push_up'],
      exerciseResults: { knee_push_up: 10 },
    })
    fakeToday('2026-12-31T12:00:00.000Z')
    renderRoute('/')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(screen.queryByRole('heading', { name: 'Time for a placement retest' })).not.toBeInTheDocument()
    cleanup()
    const { router } = renderRoute('/retest')
    await screen.findByRole('heading', { level: 1, name: 'PlainFit' })
    expect(path(router)).toBe('/')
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

// --- Choose individual exercises (specs/features/20261214-2113-choose-individual-exercises.md) ---

describe('picking exercises in onboarding (choose individual exercises spec AC1-AC11, AC15)', () => {
  /** Opens the exercises screen from the intro link: nothing checked (AC2). */
  async function fromIntro() {
    const rendered = renderRoute('/onboarding')
    await rendered.user.click(await screen.findByRole('link', { name: 'Choose exercise types' }))
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    return rendered
  }

  /** The spec's assumed onboarding data: Push picked as Knee Push-up and Push-up; Squat, Hips, Pull, Plank Automatic. */
  async function chooseSpecSelection(user: UserEvent) {
    await user.click(pick('Push', 'Knee Push-up'))
    await user.click(pick('Push', 'Push-up'))
    for (const type of ['Squat', 'Hips', 'Pull', 'Plank']) await user.click(automatic(type))
  }

  it('AC1, AC3: every exercise has a thumbnail; picking unchecks "Automatic" and "Automatic" clears the picks', async () => {
    const { user } = renderRoute('/onboarding/exercises')
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    expect(within(group('Push')).getAllByRole('checkbox').map((c) => c.closest('label')?.textContent)).toEqual([
      'Automatic', 'Wall Push-up', 'Incline Push-up', 'Knee Push-up', 'Push-up', 'Decline Push-up', 'Diamond Push-up', 'Archer Push-up',
    ])
    expect(screen.getAllByTestId('exercise-thumbnail')).toHaveLength(40)
    await user.click(automatic('Push'))
    await user.click(pick('Push', 'Knee Push-up'))
    expect(automatic('Push')).not.toBeChecked()
    await user.click(pick('Push', 'Diamond Push-up'))
    expect(pick('Push', 'Knee Push-up')).toBeChecked()
    await user.click(automatic('Push'))
    expect(pick('Push', 'Knee Push-up')).not.toBeChecked()
    expect(pick('Push', 'Diamond Push-up')).not.toBeChecked()
  })

  it('AC4: with nothing checked, or only Finishers picks, the alert shows; any other pick is valid', async () => {
    const { user, router } = await fromIntro()
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise besides Finishers.')
    // Burpee needs its test, so the primary is "Next"; it still doesn't move on.
    await user.click(pick('Finishers', 'Burpee'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise besides Finishers.')
    await user.click(pick('Pull', 'Superman'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(path(router)).toBe('/onboarding/exercises')
  })

  it('AC5: bar exercises are disabled with "Needs a pull-up bar" until the bar is checked; their picks stay', async () => {
    const { user } = await fromIntro()
    for (const name of ['Scapular Pull-up', 'Negative Pull-up', 'Pull-up']) {
      expect(pick('Pull', name)).toBeDisabled()
      expect(pick('Pull', name)).toHaveAccessibleDescription('Needs a pull-up bar')
    }
    expect(pick('Pull', 'Superman')).toBeEnabled()
    await user.click(checkbox('Pull-up bar'))
    expect(pick('Pull', 'Pull-up')).toBeEnabled()
    expect(pick('Pull', 'Pull-up')).not.toHaveAccessibleDescription()
    await user.click(pick('Pull', 'Pull-up'))
    await user.click(checkbox('Pull-up bar'))
    expect(pick('Pull', 'Pull-up')).toBeDisabled()
    expect(pick('Pull', 'Pull-up')).toBeChecked()
    // Only a bar pick, bar unchecked: Pull is left out, so nothing is selected (AC4).
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one exercise besides Finishers.')
  })

  it('AC7-AC11, AC15: placement tests, then the Knee Push-up test; the result lists both and the workouts', async () => {
    useTimerClock()
    const { user, router } = renderRoute('/onboarding')
    await user.click(await screen.findByRole('link', { name: 'Choose exercise types' }))
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await chooseSpecSelection(user)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await completePushUps(user, 14)
    await completeSquats(user, 30)
    await timePlank(user, 45)
    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Knee Push-up' })).toBeInTheDocument()
    expect(path(router)).toBe('/onboarding/test/knee_push_up')
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/onboarding/plank')
    expect(
      screen.getByText("Do as many reps as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0."),
    ).toBeInTheDocument()
    expect(screen.queryByText('Test your weaker side.')).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'How to do Knee Push-up' })).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Reps done' })).toHaveValue(0)
    await setStepper(user, 'Reps done', 20)
    await user.click(screen.getByRole('button', { name: 'See my program' }))

    expect(await screen.findByRole('heading', { name: 'Intermediate Full Body' })).toBeInTheDocument()
    expect(screen.getByText('Push-ups: 14')).toBeInTheDocument()
    expect(screen.getByText('Knee Push-up: 20 reps')).toBeInTheDocument()
    // Workout A: Knee Push-up, Push-up, Squat, Pull, Hips, Plank (no finisher): 6 of 6 → 30 min (AC15).
    expect(screen.getByText('3 days a week · about 30 min')).toBeInTheDocument()
    const saved = await getSavedProgram()
    expect(saved?.picks).toEqual(['knee_push_up', 'push_up'])
    expect(saved?.exerciseTypes).toEqual(['push', 'squat', 'hinge', 'pull', 'plank'])
    // Program levels come from the placement tests only; a picked Push gets its level from push-ups (AC10).
    expect(saved?.chainLevels.find((c) => c.chain === 'push')).toMatchObject({ level: 4 })
  })

  it('AC8: a per-side hold: Start, Stop, then "Seconds held each side" and the weaker side line', async () => {
    useTimerClock()
    const { user } = await fromIntro()
    await user.click(automatic('Pull'))
    await user.click(pick('Side plank', 'Side Plank'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Side Plank' })).toBeInTheDocument()
    expect(screen.getByText('Hold as long as you can with good form. Tap Stop when your form breaks.')).toBeInTheDocument()
    expect(screen.getByText('Test your weaker side.')).toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    await timePlank(user, 25)
    expect(screen.getByRole('spinbutton', { name: 'Seconds held each side' })).toHaveValue(25)
    await user.click(screen.getByRole('button', { name: 'See my program' }))
    expect(await screen.findByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument()
    expect(screen.getByText('Side Plank: 25 s each side')).toBeInTheDocument()
  })

  it('AC9: a test step opened directly, or for an exercise not picked in this visit, returns to the intro', async () => {
    const { user, router } = renderRoute('/onboarding/test/knee_push_up')
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(router)).toBe('/onboarding')
    await user.click(screen.getByRole('link', { name: 'Choose exercise types' }))
    await screen.findByRole('heading', { name: 'Choose your exercises' })
    await user.click(pick('Pull', 'Superman'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { level: 1, name: 'Superman' })
    await act(() => router.navigate('/onboarding/test/knee_push_up'))
    await screen.findByRole('button', { name: 'Start placement test' })
    expect(path(router)).toBe('/onboarding')
  })

  it('Back from an exercise test keeps its value', async () => {
    const { user } = await fromIntro()
    await user.click(pick('Pull', 'Superman'))
    await user.click(pick('Shoulders', 'Pike Push-up'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { level: 1, name: 'Pike Push-up' })
    await setStepper(user, 'Reps done', 7)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { level: 1, name: 'Superman' })
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await screen.findByRole('heading', { level: 1, name: 'Pike Push-up' })
    expect(screen.getByRole('spinbutton', { name: 'Reps done' })).toHaveValue(7)
  })
})

describe('/exercises with picks (choose individual exercises spec AC7, AC12, AC16, AC22)', () => {
  const INTERMEDIATE = { pushUpsMax: 14, squats60s: 30, plankSec: 45 }

  it('picking an untested exercise runs its test under /exercises and saves; home shows it, picking again needs no test', async () => {
    await seedProgram(INTERMEDIATE)
    const { user, router } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(pick('Push', 'Knee Push-up'))
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByRole('heading', { level: 1, name: 'Knee Push-up' })
    expect(path(router)).toBe('/exercises/test/knee_push_up')
    expect(screen.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/exercises')
    await setStepper(user, 'Reps done', 20)
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect(screen.getByText('Knee Push-up')).toBeInTheDocument()
    expect(screen.queryByText('Push-up')).not.toBeInTheDocument()
    expect(await db.userChainLevels.get('push')).toMatchObject({ level: 4 })

    await user.click(screen.getByRole('link', { name: 'Exercises' }))
    await screen.findByRole('heading', { name: 'Your exercises' })
    expect(pick('Push', 'Knee Push-up')).toBeChecked()
    await user.click(automatic('Push'))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    await user.click(screen.getByRole('link', { name: 'Exercises' }))
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(pick('Push', 'Knee Push-up'))
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })

  it('a picked Push-up with a push-ups result already needs no test', async () => {
    await seedProgram(INTERMEDIATE)
    const { user } = renderRoute('/exercises')
    await screen.findByRole('heading', { name: 'Your exercises' })
    await user.click(pick('Push', 'Push-up'))
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Next workout: Workout A: Push, legs and hips')
    expect((await getSavedProgram())?.picks).toEqual(['push_up'])
  })
})
