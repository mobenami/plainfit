// E2E for specs/features/20261203-1627-placement-retest.md.
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context (empty IndexedDB) and sets up its own data
// through the app. Dates and timers run on Playwright's clock, in UTC.

import { expect, test, type Page } from '@playwright/test'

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
const prompt = (page: Page) => page.getByRole('heading', { level: 2, name: 'Time for a placement retest', exact: true })
const target = (page: Page) => page.getByTestId('set-target')
const changes = (page: Page) =>
  page.getByRole('region', { name: 'What changed' }).getByRole('listitem')

type Placement = { pushUps: number; squats: number; plank: number }
const P1: Placement = { pushUps: 3, squats: 15, plank: 25 }
const P2: Placement = { pushUps: 10, squats: 35, plank: 60 }
const WORKOUT_A = 'Workout A: Push, legs and hips'

const PROMPT_TEXT = "Three quick tests check that your program still fits. Your levels won't go down."
const BLOCKED = 'Finish or end your workout first. Then you can retake the test.'

/** Answers the three timed steps (onboarding or retest), up to the plank's submit button. */
async function answerSteps(page: Page, p: Placement) {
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
}

/** Installs the clock at `startIso`, runs onboarding through the app, and goes home. */
async function onboard(page: Page, p: Placement = P1, startIso = '2026-12-01T09:00:00Z') {
  await instrument(page)
  await page.clock.install({ time: new Date(startIso) })
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await answerSteps(page, p)
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

/** Moves the device clock to `iso` and reopens the app at home. */
async function goHomeAt(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

/** Runs a whole retest from `/retest` and lands on the result screen. */
async function retest(page: Page, p: Placement) {
  await page.goto('/retest')
  await button(page, 'Start retest').click()
  await answerSteps(page, p)
  await button(page, 'See my results').click()
  await expect(h1(page, 'Retest results')).toBeVisible()
}

async function skipRest(page: Page) {
  await expect(h1(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

/** Logs a reps slot at its prefilled target, rated Good, then moves on. */
async function repsSlot(page: Page, sets: number, then: 'Next exercise' | 'Finish workout' = 'Next exercise') {
  for (let i = 0; i < sets; i++) {
    await button(page, 'Log set').click()
    if (i < sets - 1) await skipRest(page)
  }
  await expect(h1(page, /^How did .* feel\?$/)).toBeVisible()
  await button(page, then).click()
  if (then === 'Next exercise') await skipRest(page)
}

async function timedSlot(page: Page, sets: number, seconds: number, then: 'Next exercise' | 'Finish workout') {
  for (let i = 0; i < sets; i++) {
    await button(page, 'Start').click()
    await page.clock.runFor(seconds * 1000)
    await button(page, 'Log set').click()
    if (i < sets - 1) await skipRest(page)
  }
  await expect(h1(page, /^How did .* feel\?$/)).toBeVisible()
  await button(page, then).click()
}

async function endWorkout(page: Page) {
  await button(page, 'End workout').click()
  await page.getByRole('dialog', { name: 'End workout?' }).getByRole('button', { name: 'End workout' }).click()
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

// ---------------------------------------------------------------------------
// Prompt on home (AC1)
// ---------------------------------------------------------------------------

test.describe('prompt on home', () => {
  test('AC1: hidden in week 4, shown from week 5 with the deload note, and still in week 7', async ({ page }) => {
    await onboard(page)
    await goHomeAt(page, '2026-12-28T10:00:00Z')
    await expect(prompt(page)).toHaveCount(0)

    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
    await expect(page.getByText(PROMPT_TEXT)).toBeVisible()
    await expect(link(page, 'Retake test')).toHaveAttribute('href', '/retest')
    await expect(button(page, 'Not now')).toBeVisible()
    await expect(button(page, 'Start workout')).toBeVisible()
    await expect(page.getByText('Deload week: one set fewer per exercise.')).toBeVisible()

    await goHomeAt(page, '2027-01-12T10:00:00Z')
    await expect(prompt(page)).toBeVisible()

    await link(page, 'Retake test').click()
    await expect(page).toHaveURL(/\/retest$/)
  })

  test('AC1, AC16: "Not now" hides it until week 10, across reloads', async ({ page }) => {
    await onboard(page)
    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await button(page, 'Not now').click()
    await expect(prompt(page)).toHaveCount(0)
    await page.reload()
    await expect(h1(page, 'PlainFit')).toBeVisible()
    await expect(prompt(page)).toHaveCount(0)
    await goHomeAt(page, '2027-01-26T10:00:00Z')
    await expect(prompt(page)).toHaveCount(0)
    await goHomeAt(page, '2027-02-02T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
  })

  test('AC1: a retest in week 2 does not count for week 5', async ({ page }) => {
    await onboard(page)
    await page.clock.setSystemTime(new Date('2026-12-10T10:00:00Z'))
    await retest(page, P1)
    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
  })

  test('AC1: a retest in week 5 hides the prompt until week 10', async ({ page }) => {
    await onboard(page)
    await page.clock.setSystemTime(new Date('2026-12-30T10:00:00Z'))
    await retest(page, P1)
    await goHomeAt(page, '2026-12-30T12:00:00Z')
    await expect(prompt(page)).toHaveCount(0)
    await goHomeAt(page, '2027-02-01T10:00:00Z')
    await expect(prompt(page)).toHaveCount(0)
    await goHomeAt(page, '2027-02-02T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
  })

  test('AC1: no prompt while a workout is in progress', async ({ page }) => {
    await onboard(page)
    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await button(page, 'Start workout').click()
    await expect(target(page)).toBeVisible()
    await page.goto('/')
    await expect(page.getByText('Workout in progress')).toBeVisible()
    await expect(prompt(page)).toHaveCount(0)
  })

  test('AC18: a failed "Not now" keeps the prompt with an error, and the retry works', async ({ page }) => {
    await onboard(page)
    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await failWrites(page, true)
    await button(page, 'Not now').click()
    await expect(page.getByRole('alert')).toHaveText("Couldn't save this on this device. Try again.")
    await expect(prompt(page)).toBeVisible()
    await failWrites(page, false)
    await button(page, 'Not now').click()
    await expect(prompt(page)).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------
// Entry and flow (AC2-AC6)
// ---------------------------------------------------------------------------

test.describe('entry and flow', () => {
  test('AC2: /history links to the retest with no workouts and with one', async ({ page }) => {
    await onboard(page)
    await page.goto('/history')
    await expect(page.getByText('No workouts yet. Start your first one.')).toBeVisible()
    await expect(link(page, 'Retake placement test')).toHaveAttribute('href', '/retest')

    await page.goto('/')
    await button(page, 'Start workout').click()
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await page.goto('/history')
    await expect(page.getByRole('heading', { level: 2, name: 'Workouts' })).toBeVisible()
    await link(page, 'Retake placement test').click()
    await expect(page).toHaveURL(/\/retest$/)
  })

  test('AC3, AC4: the intro and the three steps, with Back inside /retest', async ({ page }) => {
    await onboard(page)
    await page.goto('/retest')
    await expect(h1(page, 'Placement retest')).toBeVisible()
    await expect(
      page.getByText('The same three tests as when you started: push-ups, squats in 60 seconds and a plank hold.'),
    ).toBeVisible()
    await expect(link(page, 'Back')).toHaveAttribute('href', '/')
    await button(page, 'Start retest').click()

    await expect(page).toHaveURL(/\/retest\/push-ups$/)
    await expect(h1(page, 'Push-ups')).toBeVisible()
    await spin(page, 'Push-ups done').fill('12')
    await button(page, 'Next').click()

    await expect(page).toHaveURL(/\/retest\/squats$/)
    await expect(h1(page, 'Squats in 60 seconds')).toBeVisible()
    await button(page, 'Start timer').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toBeVisible()
    await page.clock.runFor(60_000)
    await expect(page.getByText("Time's up")).toBeVisible()
    await spin(page, 'Squats done').fill('20')
    await expect(button(page, 'Restart timer')).toBeVisible()
    await button(page, 'Next').click()

    await expect(page).toHaveURL(/\/retest\/plank$/)
    await expect(h1(page, 'Plank hold')).toBeVisible()
    await button(page, 'Start').click()
    await expect(page.getByRole('timer', { name: 'Time held' })).toBeVisible()
    await page.clock.runFor(30_000)
    await button(page, 'Stop').click()
    await expect(spin(page, 'Seconds held')).toBeVisible()
    await expect(button(page, 'Restart')).toBeVisible()
    await expect(button(page, 'See my results')).toBeVisible()

    // Back moves within /retest and keeps the values.
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/retest\/squats$/)
    await expect(spin(page, 'Squats done')).toHaveValue('20')
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/retest\/push-ups$/)
    await expect(spin(page, 'Push-ups done')).toHaveValue('12')
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/retest$/)
  })

  test('AC4: a reload on squats, or opening plank directly, returns to /retest with nothing saved', async ({ page }) => {
    await onboard(page)
    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await spin(page, 'Push-ups done').fill('12')
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/retest\/squats$/)
    await page.reload()
    await expect(page).toHaveURL(/\/retest$/)
    await page.goto('/retest/plank')
    await expect(page).toHaveURL(/\/retest$/)
    await page.goto('/retest/result')
    await expect(page).toHaveURL(/\/$/)
  })

  test('AC5: a failed save keeps the values, shows the error, and "Try again" saves', async ({ page }) => {
    await onboard(page)
    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await answerSteps(page, { pushUps: 14, squats: 18, plank: 30 })
    await failWrites(page, true)
    await button(page, 'See my results').click()
    await expect(page.getByRole('alert')).toHaveText("Couldn't save your results on this device. Try again.")
    await expect(page).toHaveURL(/\/retest\/plank$/)
    await expect(spin(page, 'Seconds held')).toHaveValue('30')
    await failWrites(page, false)
    await button(page, 'Try again').click()
    await expect(h1(page, 'Retest results')).toBeVisible()
    await expect(page.getByText('Push-ups: 14 (was 3)')).toBeVisible()
  })

  test('AC6: with a workout in progress, the intro explains and the steps redirect', async ({ page }) => {
    await onboard(page)
    await button(page, 'Start workout').click()
    await expect(target(page)).toBeVisible()
    await page.goto('/retest')
    await expect(page.getByText(BLOCKED)).toBeVisible()
    await expect(button(page, 'Start retest')).toHaveCount(0)
    for (const step of ['push-ups', 'squats', 'plank']) {
      await page.goto(`/retest/${step}`)
      await expect(page).toHaveURL(/\/retest$/)
    }
    await button(page, 'Resume workout').click()
    await expect(page).toHaveURL(/\/workout$/)
    await expect(target(page)).toBeVisible()
  })

  test('AC6: a workout started in another tab blocks the save with an alert on the plank step', async ({ page, context }) => {
    await onboard(page)
    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await answerSteps(page, { pushUps: 14, squats: 18, plank: 30 })

    const other = await context.newPage()
    await other.goto('/')
    await other.getByRole('button', { name: 'Start workout', exact: true }).click()
    await expect(other).toHaveURL(/\/workout$/)

    await button(page, 'See my results').click()
    await expect(page.getByRole('alert')).toHaveText(BLOCKED)
    await expect(page).toHaveURL(/\/retest\/plank$/)
    await page.goto('/retest/result')
    await expect(page).toHaveURL(/\/$/)
  })
})

// ---------------------------------------------------------------------------
// What a retest changes, and the result (AC7-AC15)
// ---------------------------------------------------------------------------

test.describe('what a retest changes', () => {
  test('AC7: lower results keep the program, and the result says nothing changed', async ({ page }) => {
    await onboard(page, P2)
    await retest(page, P1)
    await expect(changes(page)).toHaveText(['Your program and levels stay the same.'])
    await button(page, 'Go to home').click()
    await expect(page.getByText('Intermediate Full Body')).toBeVisible()
  })

  test('AC8, AC11-AC15: same program, push raised; untouched targets stay, raised ones start fresh', async ({ page }) => {
    await onboard(page)
    // Dec 1, Workout A as prescribed.
    await button(page, 'Start workout').click()
    await repsSlot(page, 2) // Bodyweight Squat 9
    await repsSlot(page, 2) // Knee Push-up 6
    await repsSlot(page, 2) // Glute Bridge 10
    await repsSlot(page, 2) // Superman 8
    await timedSlot(page, 2, 20, 'Finish workout') // Plank 20 s
    await button(page, 'Done').click()

    await page.clock.setSystemTime(new Date('2026-12-03T10:00:00Z'))
    await retest(page, { pushUps: 14, squats: 18, plank: 30 })
    // AC13
    await expect(page.getByText('Push-ups: 14 (was 3)')).toBeVisible()
    await expect(page.getByText('Squats in 60 s: 18 (was 15)')).toBeVisible()
    await expect(page.getByText('Plank: 30 s (was 25 s)')).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'What changed' })).toBeVisible()
    await expect(changes(page)).toHaveText(['Knee Push-up → Push-up'])
    // AC14
    await expect(
      page.getByText('You alternate the two workouts: A, B, A one week, then B, A, B the next.'),
    ).toBeVisible()
    await expect(page.getByRole('region', { name: WORKOUT_A })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Workout B: Push, legs and core' })).toBeVisible()
    // AC15: the same after a reload.
    await page.reload()
    await expect(changes(page)).toHaveText(['Knee Push-up → Push-up'])
    await button(page, 'Go to home').click()

    // AC12: the new variant is tagged on home.
    await expect(
      page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem').filter({ hasText: 'Push-up' }),
    ).toHaveText('Push-up New')

    // AC11: Workout B — squat 9 (first test), Push-up 9 (65% of 14).
    await button(page, 'Start workout').click()
    await expect(h1(page, 'Bodyweight Squat')).toBeVisible()
    await expect(target(page)).toHaveText('9 reps')
    await repsSlot(page, 2)
    await expect(h1(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('9 reps')
    await endWorkout(page)

    // AC11: the next Workout A — squat 10 from its history, Push-up 9.
    await button(page, 'Start workout').click()
    await expect(h1(page, 'Bodyweight Squat')).toBeVisible()
    await expect(target(page)).toHaveText('10 reps')
    await repsSlot(page, 2)
    await expect(h1(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('9 reps')
  })

  test('AC9, AC10, AC11: a program change in week 5 starts Workout A in week 1 at fresh targets', async ({ page }) => {
    await onboard(page)
    await page.clock.setSystemTime(new Date('2026-12-29T10:00:00Z'))
    await retest(page, P2)
    const items = changes(page)
    await expect(items.first()).toContainText('New program: Intermediate Full Body')
    await expect(items.first()).toContainText(/3 days a week · about \d+ min/)
    await expect(items.filter({ hasText: 'Knee Push-up → Push-up' })).toHaveCount(1)
    await expect(items.filter({ hasText: 'Bodyweight Squat → Split Squat' })).toHaveCount(1)
    await expect(items.filter({ hasText: 'Plank → Plank with Shoulder Taps' })).toHaveCount(1)
    await expect(items.filter({ hasText: 'Pike Push-up' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Workout B: Shoulders, legs and core' })).toBeVisible()
    await button(page, 'Go to home').click()

    // AC10: same day — no deload note, no prompt, Workout A.
    await expect(page.getByText('Intermediate Full Body')).toBeVisible()
    await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    await expect(page.getByText('Deload week: one set fewer per exercise.')).toHaveCount(0)
    await expect(prompt(page)).toHaveCount(0)

    // AC11: intermediate Workout A targets.
    await button(page, 'Start workout').click()
    await expect(h1(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('8 reps')
    await repsSlot(page, 3)
    await expect(h1(page, 'Split Squat')).toBeVisible()
    await expect(target(page)).toHaveText('12 reps each side')
    await endWorkout(page)

    // AC10: the next deload week and prompt start Jan 26 2027.
    await goHomeAt(page, '2027-01-25T10:00:00Z')
    await expect(prompt(page)).toHaveCount(0)
    await goHomeAt(page, '2027-01-26T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
    await expect(page.getByText('Deload week: one set fewer per exercise.')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Offline, routing (AC17-AC19)
// ---------------------------------------------------------------------------

test.describe('offline and routing', () => {
  test('AC17: the prompt, "Not now" and a whole retest work offline', async ({ page, context }) => {
    await onboard(page)
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)

    await goHomeAt(page, '2026-12-29T10:00:00Z')
    await expect(prompt(page)).toBeVisible()
    await button(page, 'Not now').click()
    await expect(prompt(page)).toHaveCount(0)

    await retest(page, { pushUps: 14, squats: 18, plank: 30 })
    await expect(changes(page)).toHaveText(['Knee Push-up → Push-up'])
    await page.reload()
    await expect(h1(page, 'Retest results')).toBeVisible()
  })

  test('AC18: every /retest route redirects to onboarding without a program', async ({ page }) => {
    await instrument(page)
    for (const path of ['/retest', '/retest/push-ups', '/retest/squats', '/retest/plank', '/retest/result']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/onboarding$/)
    }
  })

  test('AC19: onboarding stays closed after a retest', async ({ page }) => {
    await onboard(page)
    await retest(page, P1)
    for (const path of ['/onboarding', '/onboarding/push-ups', '/onboarding/squats', '/onboarding/plank']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/$/)
    }
  })
})
