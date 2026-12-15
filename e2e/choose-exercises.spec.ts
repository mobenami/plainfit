// E2E for specs/features/20261214-2113-choose-individual-exercises.md (guest,
// one device). Written from the spec's acceptance criteria and UI contract.
// Each test starts from a fresh browser context (empty IndexedDB) and sets up
// its own data through the app. Dates and timers run on Playwright's clock, in
// UTC. AC25 (sync) lives in choose-exercises-sync.spec.ts.
//
// Test data deviations from the contract, each to keep a workout short:
// - Progression (AC18-AC20): Push picked as Knee Push-up plus Squat Automatic
//   (squats 30 → Intermediate). Workout A is Knee Push-up, then Squat; the
//   contract's "tested at 12 → initial 8" is kept.

import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'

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
const spin = (page: Page, name: string | RegExp) => page.getByRole('spinbutton', { name, exact: typeof name === 'string' })
const alertBox = (page: Page) => page.getByRole('alert')
const target = (page: Page) => page.getByRole('status', { name: 'Target' })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })
const levelChanges = (page: Page) => page.getByRole('list', { name: 'Level changes' }).getByRole('listitem')
/** Home's next-workout list, once home has loaded. */
async function nextExercises(page: Page) {
  await expect(page.getByRole('button', { name: /^(Start|Resume) workout$/ })).toBeVisible()
  return page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem').allTextContents()
}
const dayItems = (page: Page, dayName: string) =>
  page.getByRole('region', { name: dayName }).getByRole('listitem').allTextContents()

const group = (page: Page, type: string) => page.getByRole('group', { name: type, exact: true })
const inGroup = (page: Page, type: string, name: string): Locator =>
  group(page, type).getByRole('checkbox', { name, exact: true })
const automatic = (page: Page, type: string) => inGroup(page, type, 'Automatic')
const BAR = 'Pull-up bar'
const barBox = (page: Page) => page.getByRole('checkbox', { name: BAR, exact: true })

const TYPES = ['Push', 'Shoulders', 'Squat', 'Hips', 'Calves', 'Pull', 'Plank', 'Front core', 'Side plank', 'Finishers']
/** Definitions: every type's exercises in level order (40 in all). */
const TYPE_EXERCISES: Record<string, string[]> = {
  Push: ['Wall Push-up', 'Incline Push-up', 'Knee Push-up', 'Push-up', 'Decline Push-up', 'Diamond Push-up', 'Archer Push-up'],
  Shoulders: ['Pike Push-up', 'Elevated Pike Push-up'],
  Squat: ['Chair-assisted Squat', 'Bodyweight Squat', 'Split Squat', 'Bulgarian Split Squat', 'Assisted Pistol Squat'],
  Hips: ['Glute Bridge', 'Single-leg Glute Bridge', 'Elevated Single-leg Hip Thrust'],
  Calves: ['Calf Raise', 'Single-leg Calf Raise'],
  Pull: [
    'Superman',
    'Reverse Snow Angel',
    'Prone Y-T-W',
    'Towel Door Row',
    'Table Inverted Row',
    'Scapular Pull-up',
    'Negative Pull-up',
    'Pull-up',
  ],
  Plank: ['Knee Plank', 'Plank', 'Plank with Shoulder Taps', 'Long-lever Plank'],
  'Front core': ['Dead Bug', 'Tuck Hollow Hold', 'Hollow Hold'],
  'Side plank': ['Knee Side Plank', 'Side Plank'],
  Finishers: ['Jumping Jacks', 'Mountain Climbers', 'Half Burpee', 'Burpee'],
}
const BAR_EXERCISES = ['Scapular Pull-up', 'Negative Pull-up', 'Pull-up']

const ONBOARDING_LINE = 'Your workouts include only the exercises you pick. You can change this later.'
const SETTINGS_LINE = 'Your workouts include only the exercises you pick. Changes apply from your next workout.'
const SELECTION_ERROR = 'Choose at least one exercise besides Finishers.'
const SAVE_ERROR = "Couldn't save your exercises on this device. Try again."
const REPS_TEXT = "Do as many reps as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0."
const SECONDS_TEXT = 'Hold as long as you can with good form. Tap Stop when your form breaks.'
const WEAKER = 'Test your weaker side.'
const PAIN = 'If something hurts, stop. Sharp or lasting pain is a reason to rest.'

/** Opens the app at `startIso` on Playwright's clock, at the onboarding intro. */
async function start(page: Page, startIso = '2026-12-01T09:00:00Z') {
  await instrument(page)
  await page.clock.install({ time: new Date(startIso) })
  await page.goto('/')
  await expect(button(page, 'Start placement test')).toBeVisible()
}

/** From the intro, opens the onboarding exercises screen. */
async function openChooser(page: Page) {
  await link(page, 'Choose exercise types').click()
  await expect(h1(page, 'Choose your exercises')).toBeVisible()
}

/**
 * On an exercises screen: makes each listed type exactly as given ("Automatic",
 * a list of exercise names, or [] for left out). Unlisted types are untouched.
 */
async function setSelection(page: Page, selection: Record<string, 'Automatic' | string[]>) {
  for (const [type, want] of Object.entries(selection)) {
    const names = ['Automatic', ...TYPE_EXERCISES[type]!]
    const checked = want === 'Automatic' ? ['Automatic'] : want
    // Check first, then uncheck, so the group never passes through a state the test didn't ask for.
    for (const name of checked) {
      const box = inGroup(page, type, name)
      if (!(await box.isChecked())) await box.click()
    }
    for (const name of names.filter((n) => !checked.includes(n))) {
      const box = inGroup(page, type, name)
      if (await box.isChecked()) await box.click()
    }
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
const doRepsTest = async (page: Page, exercise: string, n: number) => {
  await expect(h1(page, exercise)).toBeVisible()
  await spin(page, /^Reps done/).fill(String(n))
}

/** The contract's onboarding: Push as Knee Push-up and Push-up; Squat, Hips, Pull, Plank Automatic. */
const CONTRACT_SELECTION: Record<string, 'Automatic' | string[]> = {
  Push: ['Knee Push-up', 'Push-up'],
  Squat: 'Automatic',
  Hips: 'Automatic',
  Pull: 'Automatic',
  Plank: 'Automatic',
}

/** Onboards with the contract's selection and steps (push-ups 14, squats 30, plank 45, Knee Push-up 20). */
async function onboardContract(page: Page) {
  await start(page)
  await openChooser(page)
  await setSelection(page, CONTRACT_SELECTION)
  await button(page, 'Next').click()
  await doPushUps(page, 14)
  await button(page, 'Next').click()
  await doSquats(page, 30)
  await button(page, 'Next').click()
  await doPlank(page, 45)
  await button(page, 'Next').click()
  await doRepsTest(page, 'Knee Push-up', 20)
  await button(page, 'See my program').click()
  await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()
}

/** The default placement test (every type Automatic), then home. */
async function onboardAll(page: Page, p = { pushUps: 14, squats: 30, plank: 45 }) {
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

async function openSettings(page: Page) {
  await page.goto('/exercises')
  await expect(h1(page, 'Your exercises')).toBeVisible()
}

async function skipRest(page: Page) {
  await expect(h1(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

const rating = (page: Page) => h1(page, /^How did .* feel\?$/)

/** Logs each result of a reps exercise (prefilled target when undefined), then rates it. */
async function logReps(page: Page, results: (number | undefined)[], rate: 'Easy' | 'Good' | 'Hard' = 'Good') {
  for (const [i, result] of results.entries()) {
    if (result !== undefined) await spin(page, /^Reps done/).fill(String(result))
    await button(page, 'Log set').click()
    if (i < results.length - 1) await skipRest(page)
  }
  await expect(rating(page)).toBeVisible()
  await button(page, rate).click()
}

async function startWorkout(page: Page) {
  await button(page, 'Start workout').click()
  await expect(target(page)).toBeVisible()
}

async function endWorkout(page: Page) {
  await button(page, 'End workout').click()
  await dialog(page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
  await expect(h1(page, 'Workout done')).toBeVisible()
}

async function newDay(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
  await expect(button(page, 'Start workout')).toBeVisible()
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
// The exercises screens (AC1-AC6)
// ---------------------------------------------------------------------------

test.describe('the exercises screens', () => {
  test('AC1, AC2, AC6: from the intro link, ten groups in order, Automatic then every exercise with its thumbnail, nothing checked', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await expect(page.getByText(ONBOARDING_LINE, { exact: true })).toBeVisible()
    await expect(link(page, 'Back')).toBeVisible()

    const groups = page.getByRole('group')
    await expect(groups).toHaveCount(TYPES.length)
    for (const [i, type] of TYPES.entries()) {
      await expect(groups.nth(i)).toHaveAccessibleName(type)
      const boxes = group(page, type).getByRole('checkbox')
      const names = ['Automatic', ...TYPE_EXERCISES[type]!]
      await expect(boxes).toHaveCount(names.length)
      for (const [j, name] of names.entries()) {
        await expect(boxes.nth(j)).toHaveAccessibleName(name)
        await expect(boxes.nth(j)).not.toBeChecked()
      }
      const thumbs = group(page, type).getByTestId('exercise-thumbnail')
      await expect(thumbs).toHaveCount(TYPE_EXERCISES[type]!.length)
    }
    // 40 exercises in all; Equipment stays below the groups.
    expect(Object.values(TYPE_EXERCISES).flat()).toHaveLength(40)
    const all = page.getByRole('checkbox')
    await expect(all).toHaveCount(40 + 10 + 1)
    await expect(all.last()).toHaveAccessibleName(BAR)
    await expect(page.getByRole('heading', { level: 2, name: 'Equipment', exact: true })).toBeVisible()
  })

  test('AC1: each thumbnail shows its own exercise', async ({ page }) => {
    await start(page)
    await openChooser(page)
    const thumbs = group(page, 'Push').getByTestId('exercise-thumbnail')
    await expect(thumbs.nth(0)).toHaveAttribute('data-exercise', 'wall_push_up')
    await expect(thumbs.nth(2)).toHaveAttribute('data-exercise', 'knee_push_up')
    await expect(group(page, 'Finishers').getByTestId('exercise-thumbnail').nth(3)).toHaveAttribute('data-exercise', 'burpee')
  })

  test('AC2, AC6: "Start placement test" selects Automatic for every type; /exercises shows it', async ({ page }) => {
    await start(page)
    await onboardAll(page)
    await openSettings(page)
    await expect(page.getByText(SETTINGS_LINE, { exact: true })).toBeVisible()
    for (const type of TYPES) {
      await expect(automatic(page, type)).toBeChecked()
      for (const name of TYPE_EXERCISES[type]!) await expect(inGroup(page, type, name)).not.toBeChecked()
    }
  })

  test('AC3: Automatic and the exercises exclude each other; many exercises can be checked', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await automatic(page, 'Push').click()
    await expect(automatic(page, 'Push')).toBeChecked()
    await inGroup(page, 'Push', 'Knee Push-up').click()
    await expect(automatic(page, 'Push')).not.toBeChecked()
    await inGroup(page, 'Push', 'Diamond Push-up').click()
    await expect(inGroup(page, 'Push', 'Knee Push-up')).toBeChecked()
    await expect(inGroup(page, 'Push', 'Diamond Push-up')).toBeChecked()

    await automatic(page, 'Push').click()
    await expect(automatic(page, 'Push')).toBeChecked()
    await expect(inGroup(page, 'Push', 'Knee Push-up')).not.toBeChecked()
    await expect(inGroup(page, 'Push', 'Diamond Push-up')).not.toBeChecked()

    // Unchecking Automatic leaves the group empty.
    await automatic(page, 'Push').click()
    await expect(group(page, 'Push').getByRole('checkbox', { checked: true })).toHaveCount(0)
    // Other groups are untouched.
    await expect(group(page, 'Squat').getByRole('checkbox', { checked: true })).toHaveCount(0)
  })

  test('AC4: nothing checked, or only Finishers, shows the alert and stays; a valid selection hides it', async ({ page }) => {
    await start(page)
    await openChooser(page)
    // No step is needed, so the screen's primary is "See my program" (AC7).
    await button(page, 'See my program').click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
    await expect(h1(page, 'Choose your exercises')).toBeVisible()

    await inGroup(page, 'Finishers', 'Burpee').click()
    await automatic(page, 'Finishers').click()
    await barBox(page).click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
    await button(page, 'See my program').click()
    await expect(h1(page, 'Choose your exercises')).toBeVisible()

    await inGroup(page, 'Calves', 'Calf Raise').click()
    await expect(alertBox(page)).toHaveCount(0)
  })

  test('AC5: bar exercises are disabled with "Needs a pull-up bar" until the bar is checked; unchecking keeps the pick', async ({ page }) => {
    await start(page)
    await openChooser(page)
    const pull = group(page, 'Pull')
    for (const name of BAR_EXERCISES) await expect(inGroup(page, 'Pull', name)).toBeDisabled()
    await expect(inGroup(page, 'Pull', 'Table Inverted Row')).toBeEnabled()
    await expect(pull.getByText('Needs a pull-up bar', { exact: true })).toHaveCount(BAR_EXERCISES.length)

    await barBox(page).click()
    for (const name of BAR_EXERCISES) await expect(inGroup(page, 'Pull', name)).toBeEnabled()
    await expect(pull.getByText('Needs a pull-up bar', { exact: true })).toHaveCount(0)
    await inGroup(page, 'Pull', 'Pull-up').click()
    await expect(inGroup(page, 'Pull', 'Pull-up')).toBeChecked()

    await barBox(page).click()
    await expect(inGroup(page, 'Pull', 'Pull-up')).toBeDisabled()
    await expect(inGroup(page, 'Pull', 'Pull-up')).toBeChecked()
    // Pull's only pick needs the bar, so Pull is left out: nothing else is selected.
    await button(page, 'See my program').click()
    await expect(alertBox(page)).toHaveText(SELECTION_ERROR)
  })

  test('AC5: without the bar, a bar pick is left out of workouts; checking the bar brings it back', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await barBox(page).click()
    await setSelection(page, { Push: 'Automatic', Pull: ['Superman', 'Pull-up'] })
    await button(page, 'Next').click()
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await doRepsTest(page, 'Superman', 20)
    await button(page, 'Next').click()
    await doRepsTest(page, 'Pull-up', 5)
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()
    await expect.poll(() => nextExercises(page)).toEqual(
      expect.arrayContaining([expect.stringContaining('Pull-up'), expect.stringContaining('Superman')]),
    )

    await openSettings(page)
    await barBox(page).click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    const items = await nextExercises(page)
    expect(items.some((t) => t.includes('Superman'))).toBe(true)
    expect(items.some((t) => t.startsWith('Pull-up'))).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// Tests after choosing (AC7-AC11, AC15, AC17)
// ---------------------------------------------------------------------------

test.describe('tests after choosing', () => {
  test('AC7, AC10, AC11, AC12, AC15, AC17: the contract onboarding: steps, result, workouts and first targets', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, CONTRACT_SELECTION)
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await doSquats(page, 30)
    await button(page, 'Next').click()
    await doPlank(page, 45)
    // AC7: the Knee Push-up test follows the placement tests; Push-up uses the push-ups test.
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/test\/knee_push_up$/)
    await doRepsTest(page, 'Knee Push-up', 20)
    await button(page, 'See my program').click()

    // AC10, AC11, AC15: Intermediate from the placement tests; 6 exercises in A → 30 min.
    await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()
    await expect(page.getByText('Push-ups: 14', { exact: true })).toBeVisible()
    await expect(page.getByText('Squats in 60 s: 30', { exact: true })).toBeVisible()
    await expect(page.getByText('Plank: 45 s', { exact: true })).toBeVisible()
    await expect(page.getByText('Knee Push-up: 20 reps', { exact: true })).toBeVisible()
    await expect(page.getByText('3 days a week · about 30 min', { exact: true })).toBeVisible()
    // AC12: the day regions list the picks in group order, in place of the Push slot.
    const a = await dayItems(page, 'Workout A: Push, legs and hips')
    expect(a[0]).toContain('Knee Push-up')
    expect(a[1]).toContain('Push-up')
    expect(a[1]).not.toContain('Knee')
    expect(a.some((t) => t.includes('Mountain Climbers'))).toBe(false)
    expect(a).toHaveLength(6)

    // AC14, AC17: home and the player show the picks; Knee 65% of 20 = 13, Push-up 65% of 14 = 9.
    await button(page, 'Go to home').click()
    const home = await nextExercises(page)
    expect(home[0]).toContain('Knee Push-up')
    expect(home[1]).toContain('Push-up')
    await startWorkout(page)
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('13 reps')
    await expect(page.getByText('Level 3', { exact: true })).toBeVisible()
    await expect(page.getByText('Set 1 of 3')).toBeVisible()
    await logReps(page, [undefined, undefined, undefined])
    await button(page, 'Next exercise').click()
    await skipRest(page)
    await expect(h1(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('9 reps')
    await expect(page.getByText('Level 4', { exact: true })).toBeVisible()
  })

  test('AC8: the reps test step: Back, name, demo, cue and "Reps done" from 0; Back keeps the previous step\'s value', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, { Push: ['Knee Push-up'], Plank: 'Automatic' })
    await button(page, 'Next').click()
    await doPlank(page, 45)
    await button(page, 'Next').click()
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await expect(link(page, 'Back')).toBeVisible()
    await expect(page.getByRole('img', { name: 'How to do Knee Push-up', exact: true })).toBeVisible()
    await expect(page.getByText(REPS_TEXT, { exact: true })).toBeVisible()
    await expect(spin(page, 'Reps done')).toHaveValue('0')
    await expect(page.getByText(WEAKER, { exact: true })).toHaveCount(0)

    await spin(page, 'Reps done').fill('17')
    await link(page, 'Back').click()
    await expect(h1(page, 'Plank hold')).toBeVisible()
    await expect(spin(page, 'Seconds held')).toHaveValue('45')
  })

  test('AC8: a per-side reps test says "Reps done each side" and "Test your weaker side."', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, { Squat: ['Split Squat'] })
    await button(page, 'Next').click()
    await expect(h1(page, 'Split Squat')).toBeVisible()
    await expect(spin(page, 'Reps done each side')).toHaveValue('0')
    await expect(page.getByText(WEAKER, { exact: true })).toBeVisible()
    await spin(page, 'Reps done each side').fill('10')
    await button(page, 'See my program').click()
    await expect(page.getByText('Split Squat: 10 reps each side', { exact: true })).toBeVisible()
  })

  test('AC8, AC10, AC11, AC15: a per-side seconds test; no placement test → Beginner; one exercise → about 5 min', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, { 'Side plank': ['Side Plank'] })
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/test\/side_plank$/)
    await expect(h1(page, 'Side Plank')).toBeVisible()
    await expect(page.getByText(SECONDS_TEXT, { exact: true })).toBeVisible()
    await expect(page.getByText(WEAKER, { exact: true })).toBeVisible()
    await button(page, 'Start').click()
    // As on the plank test, the stopwatch shows once started.
    await expect(page.getByRole('timer', { name: 'Time held' })).toHaveText('0 s')
    await page.clock.runFor(25_000)
    await expect(page.getByRole('timer', { name: 'Time held' })).toHaveText('25 s')
    await button(page, 'Stop').click()
    await spin(page, 'Seconds held each side').fill('25')
    await button(page, 'See my program').click()
    await expect(page.getByRole('heading', { name: 'Beginner Full Body' })).toBeVisible()
    await expect(page.getByText('Side Plank: 25 s each side', { exact: true })).toBeVisible()
    await expect(page.getByText('3 days a week · about 5 min', { exact: true })).toBeVisible()
  })

  test('AC7, AC15, AC17: a picked placement exercise runs its placement test once; Push as 2 picks with Finishers → 35 min', async ({ page }) => {
    await start(page)
    await openChooser(page)
    // Squat picked as Bodyweight Squat: its test is "Squats in 60 seconds".
    await setSelection(page, {
      Push: 'Automatic',
      Squat: ['Bodyweight Squat'],
      Hips: 'Automatic',
      Pull: 'Automatic',
      Plank: 'Automatic',
      Finishers: 'Automatic',
    })
    await button(page, 'Next').click()
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await doSquats(page, 30)
    await button(page, 'Next').click()
    await doPlank(page, 45)
    await button(page, 'See my program').click()
    // Catalog A: 6 exercises → 30 min.
    await expect(page.getByText('3 days a week · about 30 min', { exact: true })).toBeVisible()
    await button(page, 'Go to home').click()
    await startWorkout(page)
    await logReps(page, [undefined, undefined, undefined])
    await button(page, 'Next exercise').click()
    await skipRest(page)
    // AC17: squats 30 for a picked Bodyweight Squat → 19.
    await expect(h1(page, 'Bodyweight Squat')).toBeVisible()
    await expect(target(page)).toHaveText('19 reps')
  })

  test('AC15: Push picked as two exercises with Finishers Automatic → 7 exercises, about 35 min', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, {
      Push: ['Knee Push-up', 'Push-up'],
      Squat: 'Automatic',
      Hips: 'Automatic',
      Pull: 'Automatic',
      Plank: 'Automatic',
      Finishers: 'Automatic',
    })
    await button(page, 'Next').click()
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await doSquats(page, 30)
    await button(page, 'Next').click()
    await doPlank(page, 45)
    await button(page, 'Next').click()
    await doRepsTest(page, 'Knee Push-up', 20)
    await button(page, 'See my program').click()
    await expect(page.getByText('3 days a week · about 35 min', { exact: true })).toBeVisible()
  })

  test('AC9: a reload on a test step, or opening one directly, returns to /onboarding with nothing saved', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, { Push: ['Knee Push-up'] })
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/test\/knee_push_up$/)
    await page.reload()
    await expect(page).toHaveURL(/\/onboarding$/)
    await page.goto('/onboarding/test/diamond_push_up')
    await expect(page).toHaveURL(/\/onboarding$/)
    await expect(button(page, 'Start placement test')).toBeVisible()
    await page.goto('/exercises')
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test('AC9: with a program, /onboarding/test goes home and /exercises/test returns to /exercises', async ({ page }) => {
    await start(page)
    await onboardAll(page)
    await page.goto('/onboarding/test/knee_push_up')
    await expect(page).toHaveURL(/\/$/)
    await page.goto('/exercises/test/knee_push_up')
    await expect(page).toHaveURL(/\/exercises$/)
  })
})

// ---------------------------------------------------------------------------
// /exercises (AC2, AC7, AC16, AC21, AC22)
// ---------------------------------------------------------------------------

test.describe('/exercises', () => {
  test('AC7, AC16: a new pick runs its test and saves; picking it again later never repeats the test', async ({ page }) => {
    await start(page)
    await onboardAll(page)
    await openSettings(page)
    await setSelection(page, { Push: ['Diamond Push-up'] })
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/exercises\/test\/diamond_push_up$/)
    await doRepsTest(page, 'Diamond Push-up', 10)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    expect((await nextExercises(page))[0]).toContain('Diamond Push-up')

    // AC14: the set screen shows the picked exercise's catalog level; 65% of 10 → 6, raised to 8.
    await startWorkout(page)
    await expect(h1(page, 'Diamond Push-up')).toBeVisible()
    await expect(page.getByText('Level 6', { exact: true })).toBeVisible()
    await expect(target(page)).toHaveText('8 reps')
    await button(page, 'End workout').click()
    await dialog(page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
    await expect(button(page, 'Start workout')).toBeVisible()

    // Back to Automatic, then Diamond again: no test, the primary is "Save".
    await openSettings(page)
    await automatic(page, 'Push').click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await openSettings(page)
    await inGroup(page, 'Push', 'Diamond Push-up').click()
    await expect(button(page, 'Next')).toHaveCount(0)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    expect((await nextExercises(page))[0]).toContain('Diamond Push-up')
  })

  test('AC21: switching back to Automatic uses the chain level', async ({ page }) => {
    await start(page)
    await onboardAll(page)
    await openSettings(page)
    await setSelection(page, { Push: ['Diamond Push-up'] })
    await button(page, 'Next').click()
    await doRepsTest(page, 'Diamond Push-up', 10)
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await openSettings(page)
    await automatic(page, 'Push').click()
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    // Push-ups 14 places push at Push-up (level 4) on Intermediate.
    expect((await nextExercises(page))[0]).toContain('Push-up')
    expect((await nextExercises(page))[0]).not.toContain('Diamond')
  })

  test('AC22: saving works with a workout in progress, which keeps its plan', async ({ page }) => {
    await start(page)
    await onboardAll(page)
    await startWorkout(page)
    await expect(h1(page, 'Push-up')).toBeVisible()
    await openSettings(page)
    await setSelection(page, { Push: ['Push-up'] })
    // Push-up uses the push-ups test already taken: no step, "Save".
    await button(page, 'Save').click()
    await expect(page).toHaveURL(/\/$/)
    await button(page, 'Resume workout').click()
    await expect(h1(page, 'Push-up')).toBeVisible()
    await expect(page.getByText('Exercise 1 of 6')).toBeVisible()
  })

  test('AC22: a failed save keeps the checkboxes, shows the error and "Try again" saves', async ({ page }) => {
    await start(page)
    await onboardAll(page)
    await openSettings(page)
    await setSelection(page, { Push: ['Push-up'] })
    await failWrites(page, true)
    await button(page, 'Save').click()
    await expect(alertBox(page)).toHaveText(SAVE_ERROR)
    await expect(inGroup(page, 'Push', 'Push-up')).toBeChecked()
    await expect(automatic(page, 'Push')).not.toBeChecked()
    await failWrites(page, false)
    await button(page, 'Try again').click()
    await expect(page).toHaveURL(/\/$/)
    await openSettings(page)
    await expect(inGroup(page, 'Push', 'Push-up')).toBeChecked()
  })
})

// ---------------------------------------------------------------------------
// Progression of picked slots (AC14, AC18-AC20)
// ---------------------------------------------------------------------------

test.describe('progression of picked slots', () => {
  /** Push as Knee Push-up (tested at 12 → 8) and Squat Automatic (squats 30 → Intermediate). */
  async function onboardKnee(page: Page) {
    await start(page)
    await openChooser(page)
    await setSelection(page, { Push: ['Knee Push-up'], Squat: 'Automatic' })
    await button(page, 'Next').click()
    await doSquats(page, 30)
    await button(page, 'Next').click()
    await doRepsTest(page, 'Knee Push-up', 12)
    await button(page, 'See my program').click()
    await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()
    await button(page, 'Go to home').click()
    await expect(button(page, 'Start workout')).toBeVisible()
  }

  /** Workout A: the Knee Push-up slot as given, then end on Squat. */
  async function sessionA(page: Page, results: number[], rate: 'Easy' | 'Good' | 'Hard' = 'Good') {
    await startWorkout(page)
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await logReps(page, results, rate)
    await button(page, 'Next exercise').click()
    await skipRest(page)
    await endWorkout(page)
  }

  /** Workout B (Squat only): logged at its target and finished. */
  async function sessionB(page: Page) {
    await startWorkout(page)
    await logReps(page, [undefined, undefined, undefined])
    await button(page, 'Finish workout').click()
    await expect(h1(page, 'Workout done')).toBeVisible()
  }

  const expectKnee = async (page: Page, reps: number, sets: number) => {
    await startWorkout(page)
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await expect(target(page)).toHaveText(`${reps} reps`)
    await expect(page.getByText(`Set 1 of ${sets}`)).toBeVisible()
    await expect(page.getByText('Level 3', { exact: true })).toBeVisible()
    // Leave it unstarted: the next helper call starts the same workout again.
    await page.goto('/')
  }

  test('AC17-AC20: reps-only progression, no level change, and "Too hard / pain" skips at target_min', async ({ page }) => {
    await onboardKnee(page)

    // A1: 8 → 8, 8, 8 Good → 9. No level-change cards for the picked slot.
    await expectKnee(page, 8, 3)
    await page.goto('/')
    await button(page, 'Resume workout').click()
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await logReps(page, [8, 8, 8])
    await button(page, 'Next exercise').click()
    await skipRest(page)
    await endWorkout(page)
    await expect(levelChanges(page)).toHaveCount(0)

    await newDay(page, '2026-12-03T09:00:00Z')
    await sessionB(page)

    // A2: 9 → 9, 6, 6 Good → 8 (missed by 3: 9 − 2 = 7, raised to target_min).
    await newDay(page, '2026-12-05T09:00:00Z')
    await expectKnee(page, 9, 3)
    await button(page, 'Resume workout').click()
    await logReps(page, [9, 6, 6])
    await button(page, 'Next exercise').click()
    await skipRest(page)
    await endWorkout(page)

    await newDay(page, '2026-12-07T09:00:00Z')
    await sessionB(page)

    // A3: 8 → 5, 5, 5 Good → 8 (no level down).
    await newDay(page, '2026-12-09T09:00:00Z')
    await sessionA(page, [5, 5, 5])
    await newDay(page, '2026-12-11T09:00:00Z')
    await sessionB(page)

    // A4 at target_min 8: "Too hard / pain" skips the slot; next time 8 with one set fewer.
    await newDay(page, '2026-12-13T09:00:00Z')
    await startWorkout(page)
    await expect(target(page)).toHaveText('8 reps')
    await button(page, 'Too hard / pain').click()
    const d = dialog(page, 'Skip this exercise?')
    await expect(d).toContainText(PAIN)
    await expect(d).toContainText('Next time it starts lighter.')
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await d.getByRole('button', { name: 'Skip exercise' }).click()
    await expect(h1(page, 'Rest')).toBeVisible()
    await expect(page.getByText(/^Up next: /)).not.toContainText('Knee Push-up')
    await button(page, 'Skip rest').click()
    // A skip-only session keeps the same next workout (workout player AC23): log one Squat set.
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await expect(levelChanges(page)).toHaveCount(0)

    await newDay(page, '2026-12-15T09:00:00Z')
    await sessionB(page)

    // A5: 8 reps, 2 sets; logged at 8, 8 → A6 back to 3 sets, 9 reps.
    await newDay(page, '2026-12-17T09:00:00Z')
    await expectKnee(page, 8, 2)
    await button(page, 'Resume workout').click()
    await logReps(page, [8, 8])
    await button(page, 'Next exercise').click()
    await skipRest(page)
    await endWorkout(page)

    await newDay(page, '2026-12-19T09:00:00Z')
    await sessionB(page)
    await newDay(page, '2026-12-21T09:00:00Z')
    await expectKnee(page, 9, 3)
  })
})

// ---------------------------------------------------------------------------
// Retest (AC23)
// ---------------------------------------------------------------------------

test.describe('retest with picks', () => {
  test('AC23: runs only placement tests; a program change keeps the pick, which starts from its new test', async ({ page }) => {
    await start(page)
    await openChooser(page)
    await setSelection(page, { Push: ['Push-up', 'Knee Push-up'], Plank: 'Automatic' })
    await button(page, 'Next').click()
    await doPushUps(page, 14)
    await button(page, 'Next').click()
    await doPlank(page, 45)
    await button(page, 'Next').click()
    await doRepsTest(page, 'Knee Push-up', 20)
    await button(page, 'See my program').click()
    await expect(page.getByRole('heading', { name: 'Intermediate Full Body' })).toBeVisible()

    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await doPushUps(page, 30)
    await button(page, 'Next').click()
    await doPlank(page, 100)
    // Never an exercise test: the plank step is the last.
    await button(page, 'See my results').click()
    await expect(h1(page, 'Retest results')).toBeVisible()
    await expect(page.getByText('New program: Advanced Full Body', { exact: true })).toBeVisible()

    await page.goto('/')
    const home = await nextExercises(page)
    expect(home[0]).toContain('Knee Push-up')
    expect(home[1]).toContain('Push-up')
    await startWorkout(page)
    // Knee Push-up: no history in Advanced, 65% of 20 = 13.
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('13 reps')
    await expect(page.getByText('Set 1 of 4')).toBeVisible()
    await logReps(page, [undefined, undefined, undefined, undefined])
    await button(page, 'Next exercise').click()
    await skipRest(page)
    // Push-up: the retest's push-ups 30 is its latest result → 19.
    await expect(h1(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('19 reps')
  })
})

// ---------------------------------------------------------------------------
// Persistence and offline (AC24), Hebrew (AC26)
// ---------------------------------------------------------------------------

test.describe('persistence, offline and Hebrew', () => {
  test('AC24: picks, Automatic and the test result survive a reload and a new tab', async ({ page, context }) => {
    await onboardContract(page)
    await page.reload()
    await openSettings(page)
    await expect(inGroup(page, 'Push', 'Knee Push-up')).toBeChecked()
    await expect(inGroup(page, 'Push', 'Push-up')).toBeChecked()
    await expect(automatic(page, 'Squat')).toBeChecked()
    await expect(group(page, 'Calves').getByRole('checkbox', { checked: true })).toHaveCount(0)

    const tab = await context.newPage()
    await tab.goto('/')
    await tab.getByRole('button', { name: 'Start workout', exact: true }).click()
    await expect(tab.getByRole('heading', { level: 1, name: 'Knee Push-up', exact: true })).toBeVisible()
    await expect(tab.getByRole('status', { name: 'Target' })).toHaveText('13 reps')
  })

  test('AC24: offline, onboarding with a pick and its test works, and survives an offline relaunch', async ({ page, context }) => {
    await instrument(page)
    await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
    await cacheApp(page)
    await goOffline(context)
    await page.reload()
    await expect(button(page, 'Start placement test')).toBeVisible()
    await openChooser(page)
    await setSelection(page, { Push: ['Knee Push-up'] })
    await button(page, 'Next').click()
    await doRepsTest(page, 'Knee Push-up', 20)
    await button(page, 'See my program').click()
    await expect(page.getByText('Knee Push-up: 20 reps', { exact: true })).toBeVisible()
    await button(page, 'Go to home').click()
    await expect(button(page, 'Start workout')).toBeVisible()

    await page.reload()
    await expect(button(page, 'Start workout')).toBeVisible()
    await openSettings(page)
    await expect(inGroup(page, 'Push', 'Knee Push-up')).toBeChecked()
    await page.goto('/')
    await startWorkout(page)
    await expect(target(page)).toHaveText('13 reps')
  })

  test('AC26: the new labels appear in Hebrew', async ({ page }) => {
    await start(page)
    await button(page, 'עברית').click()
    await link(page, 'בחר סוגי תרגילים').click()
    await expect(page.getByRole('checkbox', { name: 'אוטומטי', exact: true }).first()).toBeVisible()
    await expect(page.getByText('דורש מוט מתח', { exact: true })).toHaveCount(BAR_EXERCISES.length)
    await expect(
      page.getByText('האימונים שלך כוללים רק את התרגילים שתבחר. אפשר לשנות את זה אחר כך.', { exact: true }),
    ).toBeVisible()
  })
})
