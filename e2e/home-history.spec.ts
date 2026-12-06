// E2E for specs/features/20261203-1615-full-home-and-history.md.
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context (empty IndexedDB) and sets up its own data
// through the app. Dates run on Playwright's clock, in UTC.

import { expect, test, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Stubs vibration and wake lock and counts their calls. */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    // Safe: test-only global on window (__calls), read back by calls().
    const w = window as unknown as Record<string, unknown>
    const calls = { vibrations: 0, wakeLocks: 0 }
    w.__calls = calls
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: () => {
        calls.vibrations++
        return true
      },
    })
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          calls.wakeLocks++
          const sentinel = {
            released: false,
            release: async () => {
              sentinel.released = true
            },
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
          }
          return sentinel
        },
      },
    })
  })
}

type Calls = { vibrations: number; wakeLocks: number }
async function calls(page: Page): Promise<Calls> {
  // Safe: __calls is set by instrument()'s init script before any page script runs.
  return page.evaluate(() => (window as unknown as { __calls: Calls }).__calls)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const h1 = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const h2 = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true })
const spin = (page: Page, name: string | RegExp) => page.getByRole('spinbutton', { name })
const exerciseList = (page: Page) =>
  page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem')
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

const P1 = { pushUps: 3, squats: 15, plank: 25 }
type Placement = typeof P1

const WORKOUT_A = 'Workout A: Push, legs and hips'
const WORKOUT_B = 'Workout B: Push, legs and core'

/** Installs the clock at `startIso`, runs the placement test through the app, and goes home. */
async function onboard(page: Page, p: Placement = P1, startIso = '2026-12-01T09:00:00Z') {
  await instrument(page)
  await page.clock.install({ time: new Date(startIso) })
  await page.goto('/')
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

/** Moves the device clock to `iso` and reopens the app at home. */
async function goHomeAt(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
}

async function startWorkout(page: Page) {
  await button(page, 'Start workout').click()
  await expect(page).toHaveURL(/\/workout$/)
}

async function skipRest(page: Page) {
  await expect(h1(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

/**
 * Logs a reps exercise (results, or the prefilled target when omitted), rated
 * Good. `then` is "Next exercise" (rest skipped) or "Finish workout".
 */
async function repsSlot(
  page: Page,
  sets: (number | null)[],
  then: 'Next exercise' | 'Finish workout' = 'Next exercise',
) {
  for (const [i, result] of sets.entries()) {
    if (result !== null) await spin(page, /^Reps done/).fill(String(result))
    await button(page, 'Log set').click()
    if (i < sets.length - 1) await skipRest(page)
  }
  await expect(h1(page, /^How did .* feel\?$/)).toBeVisible()
  await button(page, then).click()
  if (then === 'Next exercise') await skipRest(page)
}

/** Logs a seconds exercise by running each countdown to 0 (the target is prefilled). */
async function timedSlot(
  page: Page,
  sets: number,
  seconds: number,
  opts: { perSide?: boolean; then?: 'Next exercise' | 'Finish workout' } = {},
) {
  for (let i = 0; i < sets; i++) {
    for (let side = 0; side < (opts.perSide ? 2 : 1); side++) {
      await button(page, 'Start').click()
      await page.clock.runFor(seconds * 1000)
    }
    await expect(spin(page, /^Seconds held/)).toBeVisible()
    await button(page, 'Log set').click()
    if (i < sets - 1) await skipRest(page)
  }
  await expect(h1(page, /^How did .* feel\?$/)).toBeVisible()
  const then = opts.then ?? 'Next exercise'
  await button(page, then).click()
  if (then === 'Next exercise') await skipRest(page)
}

/** Ends the workout in progress from the set screen, confirms, and goes home from the summary. */
async function endWorkout(page: Page) {
  await button(page, 'End workout').click()
  await dialog(page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

/** A counted workout: start, log one set at its prefilled target, end. */
async function quickWorkout(page: Page) {
  await startWorkout(page)
  await button(page, 'Log set').click()
  await skipRest(page)
  await endWorkout(page)
}

/** P1 Workout A as prescribed: every set at its prefilled target, rated Good. */
async function playWorkoutA(page: Page) {
  await startWorkout(page)
  await repsSlot(page, [null, null]) // Bodyweight Squat 9
  await repsSlot(page, [null, null]) // Knee Push-up 6
  await repsSlot(page, [null, null]) // Glute Bridge 10
  await repsSlot(page, [null, null]) // Superman 8
  await timedSlot(page, 2, 20, { then: 'Finish workout' }) // Plank 20 s
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
}

/** P1 Workout B as prescribed, the first time (no level changes). */
async function playWorkoutB(page: Page) {
  await startWorkout(page)
  await repsSlot(page, [null, null]) // Bodyweight Squat
  await repsSlot(page, [null, null]) // Knee Push-up
  await repsSlot(page, [null, null]) // Calf Raise
  await repsSlot(page, [null, null]) // Superman
  await timedSlot(page, 2, 20) // Dead Bug 20 s
  await timedSlot(page, 2, 15, { perSide: true, then: 'Finish workout' }) // Knee Side Plank 15 s each side
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
}

/** The data rows of a chart's table, as [Date, Exercise, Best set]. */
async function chartRows(page: Page, title: string): Promise<string[][]> {
  const rows = page.getByRole('figure', { name: `${title} progress`, exact: true }).getByRole('row')
  const all = await rows.evaluateAll((els) =>
    els.map((r) => [...r.querySelectorAll('td')].map((c) => c.textContent ?? '')),
  )
  return all.filter((cells) => cells.length > 0)
}

// ---------------------------------------------------------------------------
// Empty state and routing
// ---------------------------------------------------------------------------

test.describe('empty state and routing', () => {
  test('AC1, AC4, AC10, AC11, AC13: a fresh program shows the empty home and an empty history', async ({ page }) => {
    await onboard(page)
    await expect(page.getByText('0 of 3 this week', { exact: true })).toBeVisible()
    await expect(page.getByText(/-week streak/)).toHaveCount(0)
    await expect(exerciseList(page)).toHaveText(['Bodyweight Squat', 'Knee Push-up', 'Glute Bridge', 'Superman', 'Plank'])
    await expect(page.getByText('No workouts yet. Start your first one.')).toBeVisible()
    await expect(h2(page, 'Last workout')).toHaveCount(0)
    await expect(button(page, 'Start workout')).toBeVisible()

    await link(page, 'History').click()
    await expect(page).toHaveURL(/\/history$/)
    await expect(h1(page, 'History')).toBeVisible()
    await expect(page.getByText('No workouts yet. Start your first one.')).toBeVisible()
    await expect(h2(page, 'Progress')).toHaveCount(0)
    await expect(h2(page, 'Workouts')).toHaveCount(0)
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('AC20: /history and /history/<id> redirect to onboarding without a program', async ({ page }) => {
    await instrument(page)
    await page.goto('/history')
    await expect(page).toHaveURL(/\/onboarding$/)
    await page.goto('/history/00000000-0000-4000-8000-000000000000')
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test('AC14: an unknown workout id redirects to /history', async ({ page }) => {
    await onboard(page)
    await page.goto('/history/00000000-0000-4000-8000-000000000000')
    await expect(page).toHaveURL(/\/history$/)
    await expect(h1(page, 'History')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Streak
// ---------------------------------------------------------------------------

test.describe('streak', () => {
  test('AC1, AC2: the streak grows over complete weeks and counts beyond 3', async ({ page }) => {
    await onboard(page)
    const streakLine = (text: string) => expect(page.getByText(text, { exact: true })).toBeVisible()

    await quickWorkout(page) // Dec 1
    await goHomeAt(page, '2026-12-03T10:00:00Z')
    await quickWorkout(page) // Dec 3
    await streakLine('2 of 3 this week')

    await goHomeAt(page, '2026-12-05T10:00:00Z')
    await quickWorkout(page) // Dec 5
    await streakLine('1-week streak · 3 of 3 this week')

    await goHomeAt(page, '2026-12-08T10:00:00Z')
    await streakLine('1-week streak · 0 of 3 this week')
    await quickWorkout(page) // Dec 8
    await goHomeAt(page, '2026-12-10T10:00:00Z')
    await quickWorkout(page) // Dec 10
    await goHomeAt(page, '2026-12-12T10:00:00Z')
    await quickWorkout(page) // Dec 12
    await streakLine('2-week streak · 3 of 3 this week')

    await goHomeAt(page, '2026-12-13T10:00:00Z')
    await quickWorkout(page) // Dec 13
    await streakLine('2-week streak · 4 of 3 this week')

    // AC18: the same after a reload.
    await page.reload()
    await streakLine('2-week streak · 4 of 3 this week')
  })

  test('AC2: a week that ends short breaks the streak', async ({ page }) => {
    await onboard(page)
    for (const day of ['01', '03', '05', '08', '10']) {
      await goHomeAt(page, `2026-12-${day}T10:00:00Z`)
      await quickWorkout(page)
    }
    await goHomeAt(page, '2026-12-15T10:00:00Z')
    await expect(page.getByText('0 of 3 this week', { exact: true })).toBeVisible()
    await expect(page.getByText(/-week streak/)).toHaveCount(0)
  })

  test('AC3, AC7: a workout in progress does not count, and home keeps that day\'s list', async ({ page }) => {
    await onboard(page)
    await quickWorkout(page) // Dec 1, Workout A

    // Workout B: squats logged, then Knee Push-up switched to Incline Push-up (never logged).
    await startWorkout(page)
    await repsSlot(page, [null, null])
    await expect(h1(page, 'Knee Push-up')).toBeVisible()
    await button(page, 'Too hard / pain').click()
    await dialog(page, 'Switch to an easier variant?').getByRole('button', { name: 'Switch to easier' }).click()
    await expect(h1(page, 'Incline Push-up')).toBeVisible()
    await endWorkout(page)
    await expect(page.getByText('2 of 3 this week', { exact: true })).toBeVisible()

    // Workout A in progress: not counted; the list shows that day at current levels.
    await startWorkout(page)
    await page.goto('/')
    await expect(page.getByText('Workout in progress')).toBeVisible()
    await expect(page.getByText('2 of 3 this week', { exact: true })).toBeVisible()
    await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    await expect(exerciseList(page)).toHaveText([
      'Bodyweight Squat',
      'Incline Push-up New',
      'Glute Bridge',
      'Superman',
      'Plank',
    ])
  })

  test('AC3, AC8, AC12, AC14: an empty kept workout is listed with "No sets logged." but not counted', async ({ page }) => {
    await onboard(page)
    // Bodyweight Squat (level 2) is switched before any set is logged, then the workout ends:
    // the workout is kept with no sets (workout player AC23 exception).
    await startWorkout(page)
    await expect(h1(page, 'Bodyweight Squat')).toBeVisible()
    await button(page, 'Too hard / pain').click()
    await dialog(page, 'Switch to an easier variant?').getByRole('button', { name: 'Switch to easier' }).click()
    await expect(h1(page, 'Chair-assisted Squat')).toBeVisible()
    await endWorkout(page)

    await expect(page.getByText('0 of 3 this week', { exact: true })).toBeVisible()
    await expect(h2(page, 'Last workout')).toBeVisible()
    await expect(page.getByText('No sets logged.')).toBeVisible()

    await link(page, 'History').click()
    const entry = link(page, `${WORKOUT_A} · Dec 1`)
    await expect(entry).toBeVisible()
    await entry.click()
    await expect(h1(page, WORKOUT_A)).toBeVisible()
    await expect(page.getByText('No sets logged.')).toBeVisible()
    await expect(page.getByTestId('level-change')).toHaveText(['Next time: Chair-assisted Squat'])
  })
})

// ---------------------------------------------------------------------------
// Last workout, history list, detail and charts
// ---------------------------------------------------------------------------

test.describe('last workout and history', () => {
  test('AC8, AC12, AC14-AC16: Workouts A and B as prescribed', async ({ page }) => {
    await onboard(page)
    await playWorkoutA(page) // Dec 1

    await goHomeAt(page, '2026-12-02T10:00:00Z')
    await expect(h2(page, 'Last workout')).toBeVisible()
    await expect(link(page, `${WORKOUT_A} · Dec 1`)).toBeVisible()
    for (const line of [
      'Bodyweight Squat: 9, 9 reps',
      'Knee Push-up: 6, 6 reps',
      'Glute Bridge: 10, 10 reps',
      'Superman: 8, 8 reps',
      'Plank: 20, 20 s',
    ]) {
      await expect(page.getByText(line, { exact: true })).toBeVisible()
    }

    // AC14: the detail, with no Done, no vibration and no wake lock.
    const before = await calls(page)
    await link(page, `${WORKOUT_A} · Dec 1`).click()
    await expect(h1(page, WORKOUT_A)).toBeVisible()
    await expect(page.getByText('Dec 1', { exact: true })).toBeVisible()
    await expect(page.getByText('Plank: 20, 20 s', { exact: true })).toBeVisible()
    await expect(page.getByTestId('level-change')).toHaveCount(0)
    await expect(button(page, 'Done')).toHaveCount(0)
    expect(await calls(page)).toEqual(before)
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/history$/)

    await goHomeAt(page, '2026-12-03T10:00:00Z')
    await playWorkoutB(page) // Dec 3

    await page.goto('/history')
    // AC12: sections in order, workouts newest first.
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Progress', 'Workouts'])
    await expect(link(page, `${WORKOUT_B} · Dec 3`)).toBeVisible()
    const workoutLinks = page.getByRole('link', { name: / · Dec \d+$/ })
    await expect(workoutLinks).toHaveText([`${WORKOUT_B} · Dec 3`, `${WORKOUT_A} · Dec 1`])

    // AC15, AC16: one chart per chain, in program order.
    const titles = [
      'Bodyweight Squat',
      'Knee Push-up',
      'Glute Bridge',
      'Superman',
      'Plank',
      'Calf Raise',
      'Dead Bug',
      'Knee Side Plank',
    ]
    const figures = page.getByRole('figure')
    await expect(figures).toHaveCount(titles.length)
    expect(await figures.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(
      titles.map((t) => `${t} progress`),
    )
    await expect(page.getByRole('img', { name: 'Bodyweight Squat: best set per workout' })).toBeAttached()
    const squatHeaders = page.getByRole('figure', { name: 'Bodyweight Squat progress' }).getByRole('columnheader')
    await expect(squatHeaders).toHaveText(['Date', 'Exercise', 'Best set'])
    expect(await chartRows(page, 'Bodyweight Squat')).toEqual([
      ['Dec 1', 'Bodyweight Squat', '9 reps'],
      ['Dec 3', 'Bodyweight Squat', '9 reps'],
    ])
    expect(await chartRows(page, 'Knee Side Plank')).toEqual([['Dec 3', 'Knee Side Plank', '15 s each side']])
    expect(await chartRows(page, 'Plank')).toEqual([['Dec 1', 'Plank', '20 s']])
  })

  test('AC9: a workout from last year shows the year', async ({ page }) => {
    await onboard(page, P1, '2025-12-30T09:00:00Z')
    await quickWorkout(page)
    await goHomeAt(page, '2026-01-02T10:00:00Z')
    await expect(link(page, `${WORKOUT_A} · Dec 30, 2025`)).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// "New" tag and the chart across a level change
// ---------------------------------------------------------------------------

test.describe('"New" tag', () => {
  test('AC5, AC14, AC17: a level up is tagged until logged, and the chart spans both variants', async ({ page }) => {
    await onboard(page)
    // Dec 1, Workout A: Knee Push-up 10, 10 levels push up to Push-up.
    await startWorkout(page)
    await repsSlot(page, [null, null])
    await repsSlot(page, [10, 10])
    await endWorkout(page)

    await expect(page.getByText(`Next workout: ${WORKOUT_B}`)).toBeVisible()
    await expect(exerciseList(page)).toHaveText([
      'Bodyweight Squat',
      'Push-up New',
      'Calf Raise',
      'Superman',
      'Dead Bug',
      'Knee Side Plank',
    ])

    // AC14: the detail shows the level-up card.
    await link(page, `${WORKOUT_A} · Dec 1`).click()
    await expect(page.getByTestId('level-change')).toContainText('Level up: Knee Push-up → Push-up')

    // Dec 3, Workout B with Push-up 6, 5.
    await goHomeAt(page, '2026-12-03T10:00:00Z')
    await startWorkout(page)
    await repsSlot(page, [null, null])
    await expect(h1(page, 'Push-up')).toBeVisible()
    await repsSlot(page, [6, 5])
    await endWorkout(page)

    await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    await expect(exerciseList(page)).toHaveText(['Bodyweight Squat', 'Push-up', 'Glute Bridge', 'Superman', 'Plank'])

    // AC17: one chart for the chain, titled by the newest variant.
    await page.goto('/history')
    await expect(page.getByRole('figure', { name: 'Push-up progress' })).toBeVisible()
    await expect(page.getByRole('figure', { name: 'Knee Push-up progress' })).toHaveCount(0)
    expect(await chartRows(page, 'Push-up')).toEqual([
      ['Dec 1', 'Knee Push-up', '10 reps'],
      ['Dec 3', 'Push-up', '6 reps'],
    ])
  })

  test('AC6: after a too-hard switch with no sets of the easier variant, it is tagged', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    await repsSlot(page, [null, null])
    await button(page, 'Too hard / pain').click()
    await dialog(page, 'Switch to an easier variant?').getByRole('button', { name: 'Switch to easier' }).click()
    await expect(h1(page, 'Incline Push-up')).toBeVisible()
    await endWorkout(page)
    await expect(exerciseList(page).filter({ hasText: 'Incline Push-up' })).toHaveText('Incline Push-up New')
  })

  test('AC6: after a too-hard switch with an easier set logged, it is not tagged', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    await repsSlot(page, [null, null])
    await button(page, 'Too hard / pain').click()
    await dialog(page, 'Switch to an easier variant?').getByRole('button', { name: 'Switch to easier' }).click()
    await expect(h1(page, 'Incline Push-up')).toBeVisible()
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await expect(exerciseList(page).filter({ hasText: 'Incline Push-up' })).toHaveText('Incline Push-up')
  })
})

// ---------------------------------------------------------------------------
// Offline
// ---------------------------------------------------------------------------

test.describe('offline', () => {
  test('AC19: home, history and a workout detail work offline', async ({ page, context }) => {
    await onboard(page)
    await quickWorkout(page)
    // The service worker must control the page before going offline.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)

    await page.goto('/')
    await expect(page.getByText('1 of 3 this week', { exact: true })).toBeVisible()
    await expect(link(page, `${WORKOUT_A} · Dec 1`)).toBeVisible()
    await page.goto('/history')
    await expect(page.getByRole('figure', { name: 'Bodyweight Squat progress' })).toBeVisible()
    await link(page, `${WORKOUT_A} · Dec 1`).click()
    await expect(h1(page, WORKOUT_A)).toBeVisible()
    await expect(page.getByText('Bodyweight Squat: 9 reps', { exact: true })).toBeVisible()
  })
})
