// E2E for specs/features/20261210-1831-hebrew-program-names-and-pull-up-bar.md
// (guest, one device). Written from the spec's acceptance criteria and UI
// contract. Each test starts from a fresh browser context (empty IndexedDB)
// and sets up its own data through the app. Dates and timers run on
// Playwright's clock, in UTC. AC17-AC18 (sync) live in pull-up-bar-sync.spec.ts.
//
// Test data: the contract assumes an Advanced guest with all types. To keep the
// workouts short, the workout tests pick only Push and Pull, with push-ups 30:
// Advanced, Pull at level 5; both workouts are Push then Pull (A: Pull 4 sets,
// 6-12; B: Pull 3 sets, 8-12). Pull is reached at levels 6 and 7
// through the app (two maxed workouts), so no local data is seeded.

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
const target = (page: Page) => page.getByRole('status', { name: 'Target' })
const levelChanges = (page: Page) => page.getByRole('list', { name: 'Level changes' }).getByRole('listitem')
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })
const nextExercises = (page: Page) =>
  page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem').allTextContents()

const TYPES = ['Push', 'Shoulders', 'Squat', 'Hips', 'Calves', 'Pull', 'Plank', 'Front core', 'Side plank', 'Finishers']
const BAR = 'Pull-up bar'
const SELECTION_ERROR = 'Choose at least one exercise besides Finishers.'
const SAVE_ERROR = "Couldn't save your exercises on this device. Try again."

/** Opens the app at `startIso` on Playwright's clock, at the onboarding intro. */
async function start(page: Page, startIso = '2026-12-01T09:00:00Z') {
  await instrument(page)
  await page.clock.install({ time: new Date(startIso) })
  await page.goto('/')
  await expect(button(page, 'Start placement test')).toBeVisible()
}

/** On an exercises screen: ticks exactly `checked` among the ten types. */
async function setTypes(page: Page, checked: string[]) {
  for (const name of TYPES) {
    const box = checkbox(page, name)
    if ((await box.isChecked()) !== checked.includes(name)) await box.click()
  }
}

/** The full default placement test (all types, no bar), then home. */
async function onboardAll(page: Page, p: { pushUps: number; squats: number; plank: number }) {
  await button(page, 'Start placement test').click()
  await spin(page, 'Push-ups done').fill(String(p.pushUps))
  await button(page, 'Next').click()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await spin(page, 'Squats done').fill(String(p.squats))
  await button(page, 'Next').click()
  await button(page, 'Start').click()
  await page.clock.runFor(p.plank * 1000)
  await button(page, 'Stop').click()
  await spin(page, 'Seconds held').fill(String(p.plank))
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

/** Onboarding with only Push and Pull, push-ups 30 (Advanced, Pull at 5), with or without the bar. */
async function onboardPushPull(page: Page, bar: boolean) {
  await start(page)
  await link(page, 'Choose exercise types').click()
  await expect(h1(page, 'Choose your exercises')).toBeVisible()
  await setTypes(page, ['Push', 'Pull'])
  if (bar) await checkbox(page, BAR).click()
  await button(page, 'Next').click()
  await expect(h1(page, 'Push-ups')).toBeVisible()
  await spin(page, 'Push-ups done').fill('30')
  await button(page, 'See my program').click()
  await expect(page.getByRole('heading', { name: 'Advanced Full Body' })).toBeVisible()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

async function skipRest(page: Page) {
  await expect(h1(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

const rating = (page: Page) => h1(page, /^How did .* feel\?$/)

/** Logs every set of the current reps exercise at `result` (or the prefilled target), then rates it Good. */
async function logExercise(page: Page, result?: number) {
  for (;;) {
    if (result !== undefined) await spin(page, /^Reps done/).fill(String(result))
    await button(page, 'Log set').click()
    await expect(h1(page, 'Rest').or(rating(page))).toBeVisible()
    if (await rating(page).isVisible()) break
    await button(page, 'Skip rest').click()
  }
  await button(page, 'Good').click()
}

async function nextExercise(page: Page) {
  await button(page, 'Next exercise').click()
  await skipRest(page)
  await expect(target(page)).toBeVisible()
}

async function finish(page: Page) {
  await button(page, 'Finish workout').click()
  await expect(h1(page, 'Workout done')).toBeVisible()
}

async function startWorkout(page: Page) {
  await button(page, 'Start workout').click()
  await expect(target(page)).toBeVisible()
}

/** Starts the next workout and logs Push at its target, landing on Pull. */
async function startToPull(page: Page) {
  await startWorkout(page)
  await logExercise(page)
  await nextExercise(page)
}

/** Workout A: Push at its target, then Pull with every set at `pull`, finished. */
async function playA(page: Page, pull: number) {
  await startWorkout(page)
  await logExercise(page)
  await nextExercise(page)
  await logExercise(page, pull)
  await finish(page)
}

async function newDay(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
  await expect(button(page, 'Start workout')).toBeVisible()
}

/** With the bar: A maxes Table Inverted Row (→ 6), B maxes Scapular Pull-up (→ 7). Ends at home, next A. */
async function reachNegativePullUp(page: Page) {
  await onboardPushPull(page, true)
  await playA(page, 12)
  await expect(levelChanges(page)).toContainText(['Level up: Table Inverted Row → Scapular Pull-up'])
  await newDay(page, '2026-12-02T09:00:00Z')
  await startToPull(page)
  await expect(h1(page, 'Scapular Pull-up')).toBeVisible()
  await logExercise(page, 12)
  await finish(page)
  await expect(levelChanges(page)).toContainText(['Level up: Scapular Pull-up → Negative Pull-up'])
  await newDay(page, '2026-12-03T09:00:00Z')
}

async function saveBar(page: Page, checked: boolean) {
  await page.goto('/exercises')
  await expect(h1(page, 'Your exercises')).toBeVisible()
  if ((await checkbox(page, BAR).isChecked()) !== checked) await checkbox(page, BAR).click()
  await button(page, 'Save').click()
  await expect(page).toHaveURL(/\/$/)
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
// Hebrew program names (AC1, AC2)
// ---------------------------------------------------------------------------

test.describe('Hebrew program names', () => {
  for (const { english, hebrew, p } of [
    { english: 'Beginner Full Body', hebrew: 'כל הגוף למתחילים', p: { pushUps: 3, squats: 15, plank: 25 } },
    { english: 'Intermediate Full Body', hebrew: 'כל הגוף לבינוניים', p: { pushUps: 15, squats: 30, plank: 60 } },
    { english: 'Advanced Full Body', hebrew: 'כל הגוף למתקדמים', p: { pushUps: 30, squats: 50, plank: 100 } },
  ]) {
    test(`AC1, AC2: ${english} reads "${hebrew}" in Hebrew and never "גוף מלא"`, async ({ page }) => {
      await start(page)
      await onboardAll(page, p)
      // AC2: English is unchanged.
      await expect(page.getByText(english, { exact: true })).toBeVisible()
      await button(page, 'עברית').click()
      await expect(page.getByText(hebrew, { exact: true })).toBeVisible()
      await expect(page.getByText(/גוף מלא/)).toHaveCount(0)
    })
  }
})

// ---------------------------------------------------------------------------
// The option (AC5-AC8)
// ---------------------------------------------------------------------------

test.describe('the pull-up bar option', () => {
  test('AC5, AC6: onboarding shows the Equipment section below the types, unchecked', async ({ page }) => {
    await start(page)
    await link(page, 'Choose exercise types').click()
    await expect(h1(page, 'Choose your exercises')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Equipment', exact: true })).toBeVisible()
    await expect(page.getByText('Check what you have at home.', { exact: true })).toBeVisible()
    // The bar is the last checkbox, after the ten type groups.
    await expect(page.getByRole('checkbox').last()).toHaveAccessibleName(BAR)
    await expect(checkbox(page, BAR)).not.toBeChecked()
  })

  test('AC5, AC6: /exercises shows it unchecked after "Start placement test"; Hebrew labels', async ({ page }) => {
    await start(page)
    await onboardAll(page, { pushUps: 15, squats: 30, plank: 60 })
    await link(page, 'Exercises').click()
    await expect(h1(page, 'Your exercises')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Equipment', exact: true })).toBeVisible()
    await expect(checkbox(page, BAR)).not.toBeChecked()

    await link(page, 'Back').click()
    await button(page, 'עברית').click()
    // The switch has been saved once Home offers the way back.
    await expect(button(page, 'English')).toBeVisible()
    await page.goto('/exercises')
    await expect(page.getByRole('heading', { level: 2, name: 'ציוד', exact: true })).toBeVisible()
    await expect(page.getByText('סמן מה יש לך בבית.', { exact: true })).toBeVisible()
    await expect(checkbox(page, 'מוט מתח')).not.toBeChecked()
  })

  test('AC7: only the bar checked shows the selection alert and stays', async ({ page }) => {
    await start(page)
    await link(page, 'Choose exercise types').click()
    await setTypes(page, [])
    await checkbox(page, BAR).click()
    await button(page, 'See my program').click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
    await expect(page).toHaveURL(/\/onboarding\/exercises$/)
  })

  test('AC7: the bar adds no test and is allowed with Pull unchecked', async ({ page }) => {
    await start(page)
    await link(page, 'Choose exercise types').click()
    await setTypes(page, ['Hips'])
    await checkbox(page, BAR).click()
    await expect(button(page, 'Next')).toHaveCount(0)
    await button(page, 'See my program').click()
    await expect(page).toHaveURL(/\/onboarding\/result$/)
    await button(page, 'Go to home').click()
    await page.goto('/exercises')
    await expect(checkbox(page, BAR)).toBeChecked()
    await expect(checkbox(page, 'Pull')).not.toBeChecked()
  })

  test('AC8: on /exercises, changing only the bar saves in one step; the program stays; it persists after a reload', async ({ page }) => {
    await start(page)
    await onboardAll(page, { pushUps: 30, squats: 50, plank: 100 })
    await page.goto('/exercises')
    await checkbox(page, BAR).click()
    await expect(button(page, 'Next')).toHaveCount(0)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Advanced Full Body', { exact: true })).toBeVisible()
    await expect(page.getByText('Next workout: Workout A: Push, legs and hips', { exact: true })).toBeVisible()
    await page.reload()
    await page.goto('/exercises')
    await expect(checkbox(page, BAR)).toBeChecked()
  })

  test('AC8: a failed save shows the error with "Try again" and keeps the checkbox', async ({ page }) => {
    await start(page)
    await onboardAll(page, { pushUps: 15, squats: 30, plank: 60 })
    await page.goto('/exercises')
    await checkbox(page, BAR).click()
    await failWrites(page, true)
    await button(page, 'Save').click()
    await expect(alertBox(page)).toHaveText(SAVE_ERROR)
    await expect(button(page, 'Try again')).toBeVisible()
    await expect(checkbox(page, BAR)).toBeChecked()
    await failWrites(page, false)
    await page.goto('/exercises')
    await expect(checkbox(page, BAR)).not.toBeChecked()
  })
})

// ---------------------------------------------------------------------------
// Progression (AC9-AC14)
// ---------------------------------------------------------------------------

test.describe('progression with the bar', () => {
  test('AC9: with the bar, maxing Table Inverted Row levels up to Scapular Pull-up; Day B starts at 8', async ({ page }) => {
    await onboardPushPull(page, true)
    await playA(page, 12)
    await expect(levelChanges(page)).toContainText(['Level up: Table Inverted Row → Scapular Pull-up'])
    await newDay(page, '2026-12-02T09:00:00Z')
    expect(await nextExercises(page)).toEqual(expect.arrayContaining([expect.stringContaining('Scapular Pull-up')]))
    await startToPull(page)
    await expect(h1(page, 'Scapular Pull-up')).toBeVisible()
    await expect(target(page)).toHaveText('8 reps')
  })

  test('AC10: without the bar, maxing Table Inverted Row adds a set and stays on it', async ({ page }) => {
    await onboardPushPull(page, false)
    await playA(page, 12)
    await expect(levelChanges(page)).toContainText(['Next time: 5 sets of Table Inverted Row'])
    await newDay(page, '2026-12-02T09:00:00Z')
    expect(await nextExercises(page)).toEqual(expect.arrayContaining([expect.stringContaining('Table Inverted Row')]))
  })

  test('AC12, AC13: at Negative Pull-up, unchecking shows Table Inverted Row; checking again resumes Negative Pull-up at target_min', async ({ page }) => {
    await reachNegativePullUp(page)
    expect(await nextExercises(page)).toEqual(expect.arrayContaining([expect.stringContaining('Negative Pull-up')]))

    await saveBar(page, false)
    const unchecked = await nextExercises(page)
    expect(unchecked).toEqual(expect.arrayContaining([expect.stringContaining('Table Inverted Row')]))
    expect(unchecked.some((t) => t.includes('Negative Pull-up'))).toBe(false)

    await saveBar(page, true)
    expect(await nextExercises(page)).toEqual(expect.arrayContaining([expect.stringContaining('Negative Pull-up')]))
    await startWorkout(page)
    await logExercise(page)
    await nextExercise(page)
    await expect(h1(page, 'Negative Pull-up')).toBeVisible()
    await expect(target(page)).toHaveText('6 reps')
  })

  test('AC12: unchecked at stored level 7, Table Inverted Row at target_min; "Too hard / pain" drops to Towel Door Row', async ({ page }) => {
    await reachNegativePullUp(page)
    await saveBar(page, false)
    await startWorkout(page)
    await logExercise(page)
    await nextExercise(page)
    await expect(h1(page, 'Table Inverted Row')).toBeVisible()
    await expect(target(page)).toHaveText('6 reps')
    await button(page, 'Too hard / pain').click()
    const d = dialog(page, 'Switch to an easier variant?')
    await expect(d).toContainText('Next: Towel Door Row.')
    await d.getByRole('button', { name: 'Switch to easier' }).click()
    await expect(h1(page, 'Towel Door Row')).toBeVisible()
  })

  test('AC12, AC14: checking the bar mid-workout keeps the plan; maxing the shown level 5 adds a set and keeps level 7', async ({ page }) => {
    await reachNegativePullUp(page)
    await saveBar(page, false)
    await startWorkout(page)
    await logExercise(page)
    // Mid-workout: check the bar again.
    await saveBar(page, true)
    await button(page, 'Resume workout').click()
    await nextExercise(page)
    await expect(h1(page, 'Table Inverted Row')).toBeVisible()
    await logExercise(page, 12)
    await finish(page)
    await expect(levelChanges(page)).toContainText(['Next time: 5 sets of Table Inverted Row'])
    // The stored level stayed 7: with the bar, the next workout shows Negative Pull-up.
    await newDay(page, '2026-12-04T09:00:00Z')
    expect(await nextExercises(page)).toEqual(expect.arrayContaining([expect.stringContaining('Negative Pull-up')]))
  })
})

// ---------------------------------------------------------------------------
// Offline (AC16)
// ---------------------------------------------------------------------------

test('AC16: the bar can be changed offline and is still checked after a reload', async ({ page, context }) => {
  await start(page)
  await onboardAll(page, { pushUps: 15, squats: 30, plank: 60 })
  await cacheApp(page)
  await goOffline(context)
  await page.goto('/exercises')
  await checkbox(page, BAR).click()
  await button(page, 'Save').click()
  await expect(page).toHaveURL(/\/$/)
  await page.reload()
  await page.goto('/exercises')
  await expect(checkbox(page, BAR)).toBeChecked()
})
