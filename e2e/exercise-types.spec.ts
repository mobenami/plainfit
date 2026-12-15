// E2E for specs/features/20261207-1422-choose-exercise-types.md.
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context (empty IndexedDB) and sets up its own data
// through the app. Dates and timers run on Playwright's clock, in UTC.
// AC29 (sync across devices) lives in exercise-types-sync.spec.ts.

import { expect, test, type BrowserContext, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Stubs vibration and wake lock, and lets a test make IndexedDB writes fail. */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    // Safe: test-only global on window (__failWrites), toggled by failWrites().
    const w = window as unknown as Record<string, unknown>
    w.__failWrites = false
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => ({
          released: false,
          release: async () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }),
      },
    })
    for (const method of ['add', 'put'] as const) {
      const real = IDBObjectStore.prototype[method]
      IDBObjectStore.prototype[method] = function (this: IDBObjectStore, ...args: unknown[]) {
        if (w.__failWrites) throw new DOMException('Quota exceeded', 'QuotaExceededError')
        // Safe: add and put share the same signature; the args pass through unchanged.
        return (real as (...a: unknown[]) => IDBRequest).apply(this, args)
      } as IDBObjectStore['add']
    }
  })
}

async function failWrites(page: Page, fail: boolean) {
  await page.evaluate((value) => {
    // Safe: __failWrites is the test-only flag instrument() installs.
    ;(window as unknown as { __failWrites: boolean }).__failWrites = value
  }, fail)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const h1 = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const spin = (page: Page, name: string | RegExp) => page.getByRole('spinbutton', { name })
const TYPE_GROUPS = ['Push', 'Shoulders', 'Squat', 'Hips', 'Calves', 'Pull', 'Plank', 'Front core', 'Side plank', 'Finishers']
/** A type now has no checkbox of its own: its "Automatic" box in the type's group stands for it. */
const checkbox = (page: Page, name: string) =>
  TYPE_GROUPS.includes(name)
    ? page.getByRole('group', { name, exact: true }).getByRole('checkbox', { name: 'Automatic', exact: true })
    : page.getByRole('checkbox', { name, exact: true })
const alertBox = (page: Page) => page.getByRole('alert')
const prompt = (page: Page) => page.getByRole('heading', { level: 2, name: 'Time for a placement retest', exact: true })
const dayItems = (page: Page, dayName: string) =>
  page.getByRole('region', { name: dayName }).getByRole('listitem').allTextContents()
const nextExercises = (page: Page) =>
  page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem').allTextContents()

const TYPES = ['Push', 'Shoulders', 'Squat', 'Hips', 'Calves', 'Pull', 'Plank', 'Front core', 'Side plank', 'Finishers']
const ONBOARDING_LINE = 'Your workouts include only the exercises you pick. You can change this later.'
const SETTINGS_LINE = 'Your workouts include only the exercises you pick. Changes apply from your next workout.'
const SELECTION_ERROR = 'Choose at least one exercise besides Finishers.'
const SAVE_ERROR = "Couldn't save your exercises on this device. Try again."
const WORKOUT_A = 'Workout A: Push, legs and hips'
const INTERMEDIATE_B = 'Workout B: Shoulders, legs and core'
const BEGINNER_B = 'Workout B: Push, legs and core'

/** Opens the app at `startIso` on Playwright's clock, at the onboarding intro. */
async function start(page: Page, startIso = '2026-12-01T09:00:00Z') {
  await instrument(page)
  await page.clock.install({ time: new Date(startIso) })
  await page.goto('/')
  await expect(button(page, 'Start placement test')).toBeVisible()
}

/** From the intro, opens the exercises screen and leaves exactly `checked` ticked. */
async function chooseTypes(page: Page, checked: string[]) {
  await link(page, 'Choose exercise types').click()
  await expect(h1(page, 'Choose your exercises')).toBeVisible()
  await setTypes(page, checked)
}

/** On an exercises screen: ticks exactly `checked`. */
async function setTypes(page: Page, checked: string[]) {
  for (const name of TYPES) {
    const box = checkbox(page, name)
    if ((await box.isChecked()) !== checked.includes(name)) await box.click()
  }
}

const doPushUps = async (page: Page, n: number) => {
  await expect(h1(page, 'Push-ups')).toBeVisible()
  await spin(page, 'Push-ups done').fill(String(n))
}
const doSquats = async (page: Page, n: number) => {
  await expect(h1(page, 'Squats in 60 seconds')).toBeVisible()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await spin(page, 'Squats done').fill(String(n))
}
const doPlank = async (page: Page, seconds: number) => {
  await expect(h1(page, 'Plank hold')).toBeVisible()
  await button(page, 'Start').click()
  await page.clock.runFor(seconds * 1000)
  await button(page, 'Stop').click()
  await spin(page, 'Seconds held').fill(String(seconds))
}

/** The full default placement test (all types), then home. */
async function onboardAll(page: Page, p: { pushUps: number; squats: number; plank: number }) {
  await button(page, 'Start placement test').click()
  await doPushUps(page, p.pushUps)
  await button(page, 'Next').click()
  await doSquats(page, p.squats)
  await button(page, 'Next').click()
  await doPlank(page, p.plank)
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

async function goHomeAt(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

/** Loads the app once online and waits until the service worker controls it. */
async function cacheApp(page: Page) {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
}

async function goOffline(context: BrowserContext) {
  await context.setOffline(true)
}

// ---------------------------------------------------------------------------
// Onboarding (AC1-AC9, AC12)
// ---------------------------------------------------------------------------

test.describe('choosing exercise types in onboarding', () => {
  test('AC1: the intro keeps "Start placement test" and links to the exercises screen with the ten types, nothing checked', async ({ page }) => {
    await start(page)
    await expect(link(page, 'Choose exercise types')).toBeVisible()
    await link(page, 'Choose exercise types').click()
    await expect(page).toHaveURL(/\/onboarding\/exercises$/)
    await expect(h1(page, 'Choose your exercises')).toBeVisible()
    await expect(page.getByText(ONBOARDING_LINE, { exact: true })).toBeVisible()
    // choose-individual-exercises AC1, AC2: one group per type, in type order, nothing checked.
    const groups = page.getByRole('group')
    await expect(groups).toHaveCount(TYPES.length)
    for (const [i, name] of TYPES.entries()) {
      await expect(groups.nth(i)).toHaveAccessibleName(name)
      await expect(checkbox(page, name)).not.toBeChecked()
    }
    await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)
    // AC5: Back goes to the intro.
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test('AC1, AC5: "Start placement test" runs push-ups, squats and plank as today, Back to the intro', async ({ page }) => {
    await start(page)
    await button(page, 'Start placement test').click()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)
    await expect(link(page, 'Back')).toHaveAttribute('href', '/onboarding')
    await doPushUps(page, 10)
    await button(page, 'Next').click()
    await doSquats(page, 30)
    await button(page, 'Next').click()
    await doPlank(page, 60)
    await expect(button(page, 'See my program')).toBeVisible()
  })

  test('AC2: no type, or only Finishers, shows the alert and stays; it hides once valid', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Finishers'])
    await button(page, 'See my program').click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
    await expect(page).toHaveURL(/\/onboarding\/exercises$/)
    await expect(checkbox(page, 'Finishers')).toBeChecked()

    await checkbox(page, 'Finishers').click()
    await button(page, 'See my program').click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
    await expect(page).toHaveURL(/\/onboarding\/exercises$/)

    await checkbox(page, 'Pull').click()
    await expect(page.getByText(SELECTION_ERROR)).toHaveCount(0)
  })

  test('AC3-AC5, AC7, AC9: Squat unchecked skips the squats step; Back keeps choices and values; the result lists only the tests taken', async ({ page }) => {
    await start(page)
    await chooseTypes(page, TYPES.filter((t) => t !== 'Squat'))
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)

    // AC5: Back from the first step returns to the exercises screen, checkboxes kept.
    await link(page, 'Back').click()
    await expect(h1(page, 'Choose your exercises')).toBeVisible()
    await expect(checkbox(page, 'Squat')).not.toBeChecked()
    await expect(checkbox(page, 'Push')).toBeChecked()
    await button(page, 'Next').click()

    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/plank$/)
    await expect(h1(page, 'Plank hold')).toBeVisible()

    // AC5: Back to the previous checked step, value kept.
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)
    await expect(spin(page, 'Push-ups done')).toHaveValue('14')
    await button(page, 'Next').click()

    await doPlank(page, 45)
    await button(page, 'See my program').click()
    await expect(page).toHaveURL(/\/onboarding\/result$/)
    // AC7: push 14 and plank 45 → intermediate.
    await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()
    await expect(page.getByText('Push-ups: 14', { exact: true })).toBeVisible()
    await expect(page.getByText('Plank: 45 s', { exact: true })).toBeVisible()
    await expect(page.getByText(/^Squats in 60 s/)).toHaveCount(0)
    // AC10: no squat in either workout.
    for (const day of [WORKOUT_A, INTERMEDIATE_B]) {
      expect((await dayItems(page, day)).some((t) => /Squat/.test(t))).toBe(false)
    }
  })

  test('AC4, AC7, AC9, AC12: only Pull submits from the exercises screen; beginner with Superman in both workouts', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Pull'])
    await expect(button(page, 'Next')).toHaveCount(0)
    await button(page, 'See my program').click()
    await expect(page).toHaveURL(/\/onboarding\/result$/)
    await expect(page.getByRole('heading', { name: 'Beginner Full Body' })).toBeVisible()
    await expect(page.getByText(/^(Push-ups|Squats in 60 s|Plank):/)).toHaveCount(0)
    expect(await dayItems(page, WORKOUT_A)).toEqual(['Superman'])
    expect(await dayItems(page, BEGINNER_B)).toEqual(['Superman'])

    await button(page, 'Go to home').click()
    await expect(button(page, 'Start workout')).toBeVisible()
    expect((await nextExercises(page)).map((t) => t.trim())).toEqual(['Superman'])
  })

  test('AC12: Intermediate with only Push: Workout B gets Push copied from A', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Push'])
    await button(page, 'Next').click()
    await doPushUps(page, 14)
    await button(page, 'See my program').click()
    await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()
    expect(await dayItems(page, WORKOUT_A)).toEqual(['Push-up'])
    expect(await dayItems(page, INTERMEDIATE_B)).toEqual(['Push-up'])
  })

  test('AC6: after a reload on push-ups, all three tests run', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Push', 'Pull'])
    await button(page, 'Next').click()
    await expect(h1(page, 'Push-ups')).toBeVisible()
    await page.reload()
    await expect(h1(page, 'Push-ups')).toBeVisible()
    await expect(spin(page, 'Push-ups done')).toHaveValue('0')
    await doPushUps(page, 10)
    await button(page, 'Next').click()
    await expect(h1(page, 'Squats in 60 seconds')).toBeVisible()
  })

  test('AC6: squats or plank opened without earlier answers returns to the intro, nothing saved', async ({ page }) => {
    await start(page)
    for (const step of ['squats', 'plank']) {
      await page.goto(`/onboarding/${step}`)
      await expect(page).toHaveURL(/\/onboarding$/)
      await expect(button(page, 'Start placement test')).toBeVisible()
    }
  })
})

// ---------------------------------------------------------------------------
// Changing types later (AC13, AC15-AC21, AC27)
// ---------------------------------------------------------------------------

test.describe('/exercises', () => {
  const INTERMEDIATE = { pushUps: 14, squats: 30, plank: 45 }

  test('AC15, AC16, AC27: unchecking Push saves in one step, adapts the next workout and persists after a reload', async ({ page }) => {
    await start(page)
    await onboardAll(page, INTERMEDIATE)
    await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    expect((await nextExercises(page)).some((t) => t.includes('Push-up'))).toBe(true)

    await link(page, 'Exercises').click()
    await expect(page).toHaveURL(/\/exercises$/)
    await expect(h1(page, 'Your exercises')).toBeVisible()
    await expect(page.getByText(SETTINGS_LINE, { exact: true })).toBeVisible()
    await expect(link(page, 'Back')).toHaveAttribute('href', '/')
    for (const name of TYPES) await expect(checkbox(page, name)).toBeChecked()

    await checkbox(page, 'Push').click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    // AC16: the program and next workout stay; only the exercises change.
    await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    await expect(page.getByText('Intermediate Full Body')).toBeVisible()
    await expect(button(page, 'Start workout')).toBeVisible()
    expect((await nextExercises(page)).some((t) => t.includes('Push-up'))).toBe(false)

    await page.reload()
    await expect(button(page, 'Start workout')).toBeVisible()
    expect((await nextExercises(page)).some((t) => t.includes('Push-up'))).toBe(false)
    await page.goto('/exercises')
    await expect(checkbox(page, 'Push')).not.toBeChecked()
    await expect(checkbox(page, 'Squat')).toBeChecked()
  })

  test('AC17: checking Push with no level runs the push-ups test under /exercises; "Save" adds it with the program unchanged', async ({ page }) => {
    await start(page)
    await chooseTypes(page, TYPES.filter((t) => t !== 'Push'))
    await button(page, 'Next').click()
    await doSquats(page, 30)
    await button(page, 'Next').click()
    await doPlank(page, 45)
    await button(page, 'See my program').click()
    await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()
    await button(page, 'Go to home').click()

    await link(page, 'Exercises').click()
    await expect(checkbox(page, 'Push')).not.toBeChecked()
    await checkbox(page, 'Push').click()
    await expect(button(page, 'Save')).toHaveCount(0)
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/exercises\/push-ups$/)
    await expect(link(page, 'Back')).toHaveAttribute('href', '/exercises')

    // A reload saves nothing and returns to /exercises.
    await page.reload()
    await expect(page).toHaveURL(/\/exercises$/)
    await expect(checkbox(page, 'Push')).not.toBeChecked()

    await checkbox(page, 'Push').click()
    await button(page, 'Next').click()
    await doPushUps(page, 14)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Intermediate Full Body')).toBeVisible()
    await expect(button(page, 'Start workout')).toBeVisible()
    expect((await nextExercises(page)).some((t) => t.includes('Push-up'))).toBe(true)
  })

  test('AC18: Push unchecked and checked again saves with no test and keeps its level', async ({ page }) => {
    await start(page)
    await onboardAll(page, INTERMEDIATE)
    await page.goto('/exercises')
    await checkbox(page, 'Push').click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)

    await link(page, 'Exercises').click()
    await checkbox(page, 'Push').click()
    await expect(button(page, 'Next')).toHaveCount(0)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(button(page, 'Start workout')).toBeVisible()
    expect((await nextExercises(page)).some((t) => t.includes('Push-up'))).toBe(true)
  })

  test('AC2: the settings screen refuses only Finishers', async ({ page }) => {
    await start(page)
    await onboardAll(page, INTERMEDIATE)
    await page.goto('/exercises')
    await setTypes(page, ['Finishers'])
    await button(page, 'Save').click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
    await expect(page).toHaveURL(/\/exercises$/)
  })

  test('AC20: a failed save keeps the checkboxes, offers "Try again", and changes nothing', async ({ page }) => {
    await start(page)
    await onboardAll(page, INTERMEDIATE)
    await page.goto('/exercises')
    await checkbox(page, 'Push').click()
    await failWrites(page, true)
    await button(page, 'Save').click()
    await expect(alertBox(page)).toHaveText(SAVE_ERROR)
    await expect(button(page, 'Try again')).toBeVisible()
    await expect(checkbox(page, 'Push')).not.toBeChecked()
    // Still on the screen (React Router adds ?index after a post to an index route).
    await expect(h1(page, 'Your exercises')).toBeVisible()
    await expect(page).toHaveURL(/\/exercises(\?index)?$/)

    await failWrites(page, false)
    await page.goto('/')
    await expect(button(page, 'Start workout')).toBeVisible()
    expect((await nextExercises(page)).some((t) => t.includes('Push-up'))).toBe(true)
  })

  test('AC21: saving with a workout in progress keeps that workout\'s plan', async ({ page }) => {
    await start(page)
    await onboardAll(page, INTERMEDIATE)
    await button(page, 'Start workout').click()
    await expect(h1(page, 'Push-up')).toBeVisible()

    await page.goto('/exercises')
    await checkbox(page, 'Push').click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)

    await page.goto('/workout')
    await expect(h1(page, 'Push-up')).toBeVisible()
  })

  test('redirects /exercises to onboarding without a program', async ({ page }) => {
    await start(page)
    await page.goto('/exercises')
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test('AC27: onboarding with a selection and /exercises work offline', async ({ page, context }) => {
    await instrument(page)
    await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
    await cacheApp(page)
    await goOffline(context)
    await page.reload()
    await chooseTypes(page, ['Pull', 'Calves'])
    await button(page, 'See my program').click()
    await expect(page.getByRole('heading', { name: 'Beginner Full Body' })).toBeVisible()
    await button(page, 'Go to home').click()

    await link(page, 'Exercises').click()
    await checkbox(page, 'Calves').click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await page.reload()
    await page.goto('/exercises')
    await expect(checkbox(page, 'Calves')).not.toBeChecked()
    await expect(checkbox(page, 'Pull')).toBeChecked()
  })
})

// ---------------------------------------------------------------------------
// Retest (AC23-AC26)
// ---------------------------------------------------------------------------

test.describe('retest with a selection', () => {
  test('AC23-AC25: Push and Plank: adapted prompt and intro, push-ups then plank, results with "(was n)"', async ({ page }) => {
    await start(page)
    await chooseTypes(page, TYPES.filter((t) => t !== 'Squat'))
    await button(page, 'Next').click()
    await doPushUps(page, 3)
    await button(page, 'Next').click()
    await doPlank(page, 25)
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()

    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
    await expect(
      page.getByText("Two quick tests check that your program still fits. Your levels won't go down.", { exact: true }),
    ).toBeVisible()
    await link(page, 'Retake test').click()
    await expect(page.getByText('Tests for the exercise types you train: push-ups and a plank hold.', { exact: true })).toBeVisible()
    await button(page, 'Start retest').click()
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/retest\/plank$/)
    await doPlank(page, 30)
    await button(page, 'See my results').click()
    await expect(h1(page, 'Retest results')).toBeVisible()
    await expect(page.getByText('Push-ups: 14 (was 3)', { exact: true })).toBeVisible()
    await expect(page.getByText('Plank: 30 s (was 25 s)', { exact: true })).toBeVisible()
    await expect(page.getByText(/^Squats in 60 s/)).toHaveCount(0)
  })

  test('AC24: one tested type gives the singular prompt', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Squat', 'Pull'])
    await button(page, 'Next').click()
    await doSquats(page, 25)
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()
    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await expect(
      page.getByText("A quick test checks that your program still fits. Your levels won't go down.", { exact: true }),
    ).toBeVisible()
  })

  test('AC25: "(was n)" uses a test taken on /exercises', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Plank', 'Pull'])
    await button(page, 'Next').click()
    await doPlank(page, 25)
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()

    await link(page, 'Exercises').click()
    await checkbox(page, 'Push').click()
    await button(page, 'Next').click()
    await doPushUps(page, 3)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)

    await page.clock.setSystemTime(new Date('2026-12-29T10:00:00Z'))
    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await doPlank(page, 30)
    await button(page, 'See my results').click()
    await expect(page.getByText('Push-ups: 14 (was 3)', { exact: true })).toBeVisible()
  })

  test('AC26: no tested type: no prompt, no history link, /retest goes home', async ({ page }) => {
    await start(page)
    await chooseTypes(page, ['Pull'])
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()
    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await expect(prompt(page)).toHaveCount(0)
    await page.goto('/history')
    await expect(h1(page, 'History')).toBeVisible()
    await expect(link(page, 'Retake placement test')).toHaveCount(0)
    for (const path of ['/retest', '/retest/push-ups', '/retest/plank']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/$/)
    }
  })

  test('AC23: a retest step for an unselected type returns to the retest intro', async ({ page }) => {
    await start(page)
    await chooseTypes(page, TYPES.filter((t) => t !== 'Squat'))
    await button(page, 'Next').click()
    await doPushUps(page, 3)
    await button(page, 'Next').click()
    await doPlank(page, 25)
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()
    await page.goto('/retest/squats')
    await expect(page).toHaveURL(/\/retest$/)
  })
})
