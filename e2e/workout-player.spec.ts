// E2E for specs/features/20261203-1242-workout-player.md.
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context (empty IndexedDB) and sets up its own data
// through the app. Dates and timers run on Playwright's clock, in UTC.

import { expect, test, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Counts tone, vibration and wake-lock calls, and lets a test make IndexedDB writes fail. */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    // Safe: test-only globals on window (__calls, __failWrites), read back by the helpers below.
    const w = window as unknown as Record<string, unknown>
    const calls = { tones: 0, vibrations: 0, wakeLocks: 0 }
    w.__calls = calls
    w.__failWrites = false

    const RealAudioContext = window.AudioContext
    if (RealAudioContext) {
      const realCreate = RealAudioContext.prototype.createOscillator
      RealAudioContext.prototype.createOscillator = function (this: AudioContext) {
        calls.tones++
        return realCreate.call(this)
      }
    }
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

type Calls = { tones: number; vibrations: number; wakeLocks: number }
async function calls(page: Page): Promise<Calls> {
  // Safe: __calls is set by instrument()'s init script before any page script runs.
  return page.evaluate(() => (window as unknown as { __calls: Calls }).__calls)
}
async function failWrites(page: Page, fail: boolean) {
  await page.evaluate((value) => {
    // Safe: __failWrites is the test-only flag instrument() installs.
    ;(window as unknown as { __failWrites: boolean }).__failWrites = value
  }, fail)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const spin = (page: Page, name: string | RegExp) => page.getByRole('spinbutton', { name })
const target = (page: Page) => page.getByRole('status', { name: 'Target' })
const levelChanges = (page: Page) =>
  page.getByRole('list', { name: 'Level changes' }).getByRole('listitem')
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

const P1 = { pushUps: 3, squats: 15, plank: 25 }
const P2 = { pushUps: 10, squats: 35, plank: 60 }
type Placement = typeof P1

/** Installs the clock at `startIso`, runs the placement test through the app, and goes home. */
async function onboard(page: Page, p: Placement, startIso = '2026-12-01T09:00:00Z') {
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

async function startWorkout(page: Page) {
  await button(page, 'Start workout').click()
  await expect(target(page)).toBeVisible()
}

/** Skips the rest screen that follows. */
async function skipRest(page: Page) {
  await expect(heading(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

/**
 * Logs a reps exercise: each result, skipping rest between sets, then the
 * rating. `then` is "Next exercise" (rest skipped too) or "Finish workout".
 */
async function repsSlot(
  page: Page,
  results: number[],
  opts: { rating?: 'Easy' | 'Good' | 'Hard'; then?: 'Next exercise' | 'Finish workout' } = {},
) {
  for (const [i, result] of results.entries()) {
    await spin(page, /^Reps done/).fill(String(result))
    await button(page, 'Log set').click()
    if (i < results.length - 1) await skipRest(page)
  }
  await expect(heading(page, /^How did .* feel\?$/)).toBeVisible()
  await button(page, opts.rating ?? 'Good').click()
  const next = opts.then ?? 'Next exercise'
  await button(page, next).click()
  if (next === 'Next exercise') {
    await skipRest(page)
    await expect(target(page)).toBeVisible()
  }
}

/** Logs a seconds exercise by running each countdown to 0. */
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
  await expect(heading(page, /^How did .* feel\?$/)).toBeVisible()
  const next = opts.then ?? 'Next exercise'
  await button(page, next).click()
  if (next === 'Next exercise') await skipRest(page)
}

/** Ends the workout in progress from the set screen and confirms. */
async function endWorkout(page: Page) {
  await button(page, 'End workout').click()
  await dialog(page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
}

/** Moves the device clock to a new day and reopens the app at home. */
async function newDay(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
}

// ---------------------------------------------------------------------------
// Routing and home
// ---------------------------------------------------------------------------

test.describe('routing and home', () => {
  test('AC4: /workout redirects to onboarding without a program, and home without a workout', async ({ page }) => {
    await instrument(page)
    await page.goto('/workout')
    await expect(page).toHaveURL(/\/onboarding$/)
    await page.goto('/workout/summary')
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test('AC1, AC4, AC28: with a program, home shows "Start workout"; /workout and /workout/summary go home', async ({ page }) => {
    await onboard(page, P1)
    await expect(page.getByText('Next workout: Workout A: Push, legs and hips')).toBeVisible()
    await page.goto('/workout')
    await expect(page).toHaveURL(/\/$/)
    await expect(button(page, 'Start workout')).toBeVisible()
    await page.goto('/workout/summary')
    await expect(page).toHaveURL(/\/$/)
  })

  test('AC2, AC3: start opens the player; home then offers "Resume workout"', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await expect(page).toHaveURL(/\/workout$/)
    await page.goto('/')
    await expect(page.getByText('Workout in progress')).toBeVisible()
    await expect(button(page, 'Start workout')).toHaveCount(0)
    await button(page, 'Resume workout').click()
    await expect(heading(page, 'Bodyweight Squat')).toBeVisible()
  })

  test('AC21a: a failed start shows the error and keeps "Start workout"', async ({ page }) => {
    await onboard(page, P1)
    await failWrites(page, true)
    await button(page, 'Start workout').click()
    await expect(page.getByRole('alert')).toHaveText("Couldn't start the workout on this device. Try again.")
    await expect(button(page, 'Start workout')).toBeVisible()
    await failWrites(page, false)
    await button(page, 'Start workout').click()
    await expect(target(page)).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------

test.describe('player', () => {
  test('AC6-AC9, AC12-AC17, AC26: P1 plays Workout A from start to summary', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)

    // AC6, AC7, AC8
    await expect(page.getByText('Exercise 1 of 5')).toBeVisible()
    await expect(page.getByText('Set 1 of 2')).toBeVisible()
    await expect(heading(page, 'Bodyweight Squat')).toBeVisible()
    await expect(page.getByText('Level 2')).toBeVisible()
    await expect(page.getByText('Target', { exact: true })).toBeVisible()
    await expect(target(page)).toHaveText('9 reps')
    await expect(button(page, 'Too hard / pain')).toBeVisible()
    await expect(button(page, 'End workout')).toBeVisible()
    const cues = button(page, 'Show cues')
    await expect(cues).toHaveAttribute('aria-expanded', 'false')
    await cues.click()
    await expect(cues).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByText('Feet shoulder width, hips below knees if comfortable, heels down.')).toBeVisible()
    await expect(spin(page, 'Reps done')).toHaveValue('9')
    expect((await calls(page)).wakeLocks).toBeGreaterThan(0)

    // AC12, AC15, AC16: rest after set 1, ending in a tone, a vibration and the next set.
    await spin(page, 'Reps done').fill('8')
    await button(page, 'Log set').click()
    await expect(heading(page, 'Rest')).toBeVisible()
    const timer = page.getByRole('timer', { name: 'Time left' })
    await expect(timer).toHaveText('60 s')
    await expect(page.getByText('Up next: Bodyweight Squat, set 2 of 2')).toBeVisible()
    await page.getByRole('button', { name: 'Add 15 seconds' }).click()
    await expect(timer).toHaveText('75 s')
    const before = await calls(page)
    await page.clock.runFor(75_000)
    await expect(page.getByText('Set 2 of 2')).toBeVisible()
    const after = await calls(page)
    expect(after.tones).toBe(before.tones + 1)
    expect(after.vibrations).toBe(before.vibrations + 1)

    // AC13, AC14
    await button(page, 'Log set').click()
    await expect(heading(page, 'How did Bodyweight Squat feel?')).toBeVisible()
    await expect(button(page, 'Good')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(page, 'Easy')).toHaveAttribute('aria-pressed', 'false')
    await expect(button(page, 'Hard')).toHaveAttribute('aria-pressed', 'false')
    await button(page, 'Next exercise').click()
    await expect(heading(page, 'Rest')).toBeVisible()
    await expect(page.getByText('Up next: Knee Push-up, set 1 of 2')).toBeVisible()
    const beforeSkip = await calls(page)
    await button(page, 'Skip rest').click()
    await expect(heading(page, 'Knee Push-up')).toBeVisible()
    expect((await calls(page)).tones).toBe(beforeSkip.tones)
    await expect(target(page)).toHaveText('6 reps')

    await repsSlot(page, [6, 6]) // Knee Push-up
    await repsSlot(page, [10, 10]) // Glute Bridge
    await repsSlot(page, [8, 8]) // Superman

    // AC9: seconds set. Plank, target 20 s; finished then stopped at 12.6 s.
    await expect(heading(page, 'Plank')).toBeVisible()
    await expect(target(page)).toHaveText('20 s')
    await button(page, 'Start').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('20 s')
    const beforePlank = await calls(page)
    await page.clock.runFor(20_000)
    await expect(page.getByText("Time's up")).toBeVisible()
    expect((await calls(page)).tones).toBe(beforePlank.tones + 1)
    await expect(spin(page, 'Seconds held')).toHaveValue('20')
    await button(page, 'Log set').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('45 s')
    await button(page, 'Skip rest').click()
    await button(page, 'Start').click()
    await page.clock.runFor(12_600)
    await button(page, 'Stop').click()
    await expect(spin(page, 'Seconds held')).toHaveValue('12')
    await button(page, 'Log set').click()

    // AC17: no rest after the last set.
    await expect(heading(page, 'How did Plank feel?')).toBeVisible()
    await button(page, 'Finish workout').click()

    // AC26
    await expect(heading(page, 'Workout done')).toBeVisible()
    await expect(page).toHaveURL(/\/workout\/summary$/)
    await expect(page.getByText('Workout A: Push, legs and hips')).toBeVisible()
    await expect(page.getByText('Bodyweight Squat: 8, 9 reps')).toBeVisible()
    await expect(page.getByText('Knee Push-up: 6, 6 reps')).toBeVisible()
    await expect(page.getByText('Plank: 20, 12 s')).toBeVisible()

    // AC25, AC28
    await button(page, 'Done').click()
    await expect(page.getByText('Next workout: Workout B: Push, legs and core')).toBeVisible()
  })

  test('AC9: Restart resets the countdown and starts it again', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await repsSlot(page, [9, 9])
    await repsSlot(page, [6, 6])
    await repsSlot(page, [10, 10])
    await repsSlot(page, [8, 8])
    await button(page, 'Start').click()
    await page.clock.runFor(5_000)
    await button(page, 'Stop').click()
    await expect(spin(page, 'Seconds held')).toHaveValue('5')
    await button(page, 'Restart').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('20 s')
    await expect(button(page, 'Stop')).toBeVisible()
  })

  test('AC11, AC30: P2 starts at Push-up 8 reps, then Split Squat 12 reps each side', async ({ page }) => {
    await onboard(page, P2)
    await startWorkout(page)
    await expect(heading(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('8 reps')
    await expect(page.getByText('Set 1 of 3')).toBeVisible()
    await repsSlot(page, [8, 8, 8])
    await expect(heading(page, 'Split Squat')).toBeVisible()
    await expect(target(page)).toHaveText('12 reps each side')
    await expect(spin(page, 'Reps done each side')).toHaveValue('12')
    await expect(button(page, 'Start')).toHaveCount(0)
  })

  test('AC10: a per-side seconds set times the left, then the right, and keeps the lower', async ({ page }) => {
    // P1 Workout B ends with Knee Side Plank, 15 s each side.
    await onboard(page, P1)
    await startWorkout(page)
    // One set, then end early to move on to Workout B.
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await expect(heading(page, 'Workout done')).toBeVisible()
    await button(page, 'Done').click()
    await startWorkout(page)
    await repsSlot(page, [9, 9]) // Bodyweight Squat
    await repsSlot(page, [6, 6]) // Knee Push-up
    await repsSlot(page, [12, 12]) // Calf Raise
    await repsSlot(page, [8, 8]) // Superman
    await timedSlot(page, 2, 20) // Dead Bug
    await expect(heading(page, 'Knee Side Plank')).toBeVisible()
    await expect(target(page)).toHaveText('15 s each side')
    await expect(page.getByText('Left side')).toBeVisible()
    await button(page, 'Start').click()
    await page.clock.runFor(15_000)
    await expect(page.getByText('Right side')).toBeVisible()
    await button(page, 'Start').click()
    await page.clock.runFor(10_400)
    await button(page, 'Stop').click()
    await expect(spin(page, 'Seconds held each side')).toHaveValue('10')
  })

  test('AC20: with sound off, rest ends with a vibration but no tone, and the setting survives a reload', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await button(page, 'Log set').click()
    const sound = page.getByRole('switch', { name: 'Sound' })
    await expect(sound).toHaveAttribute('aria-checked', 'true')
    await sound.click()
    await expect(sound).toHaveAttribute('aria-checked', 'false')
    const before = await calls(page)
    await page.clock.runFor(60_000)
    await expect(page.getByText('Set 2 of 2')).toBeVisible()
    const after = await calls(page)
    expect(after.tones).toBe(before.tones)
    expect(after.vibrations).toBe(before.vibrations + 1)

    await page.reload()
    await button(page, 'Log set').click()
    await repsSlotRatingOnly(page)
    await expect(page.getByRole('switch', { name: 'Sound' })).toHaveAttribute('aria-checked', 'false')
  })
})

/** From the rating step: "Next exercise", landing on rest. */
async function repsSlotRatingOnly(page: Page) {
  await expect(heading(page, /^How did .* feel\?$/)).toBeVisible()
  await button(page, 'Next exercise').click()
  await expect(heading(page, 'Rest')).toBeVisible()
}

// ---------------------------------------------------------------------------
// Too hard / pain
// ---------------------------------------------------------------------------

test.describe('too hard / pain', () => {
  test('AC18: above level 1, switches to the easier variant at target_min', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await repsSlot(page, [9, 9])
    await expect(heading(page, 'Knee Push-up')).toBeVisible()
    await button(page, 'Too hard / pain').click()
    const d = dialog(page, 'Switch to an easier variant?')
    await expect(d).toContainText('If something hurts, stop. Sharp or lasting pain is a reason to rest.')
    await expect(d).toContainText('Next: Incline Push-up.')
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await d.getByRole('button', { name: 'Cancel' }).click()
    await expect(d).toHaveCount(0)
    await expect(heading(page, 'Knee Push-up')).toBeVisible()

    await button(page, 'Too hard / pain').click()
    await d.getByRole('button', { name: 'Switch to easier' }).click()
    await expect(heading(page, 'Incline Push-up')).toBeVisible()
    await expect(page.getByText('Set 1 of 2')).toBeVisible()
    await expect(target(page)).toHaveText('6 reps')

    // AC19, AC26, AC27: the rating still follows, and the summary shows the drop.
    await repsSlot(page, [6, 6])
    await endWorkout(page)
    await expect(heading(page, 'Workout done')).toBeVisible()
    const cards = levelChanges(page)
    await expect(cards).toHaveCount(1)
    await expect(cards).toHaveText('Next time: Incline Push-up')
  })

  test('AC18: at level 1, skips the rest of the exercise with no rating', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await repsSlot(page, [9, 9])
    await repsSlot(page, [6, 6])
    await expect(heading(page, 'Glute Bridge')).toBeVisible()
    await button(page, 'Too hard / pain').click()
    const d = dialog(page, 'Skip this exercise?')
    await expect(d).toContainText('If something hurts, stop. Sharp or lasting pain is a reason to rest.')
    await expect(d).toContainText('This is the easiest variant.')
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await d.getByRole('button', { name: 'Skip exercise' }).click()
    await expect(heading(page, 'Rest')).toBeVisible()
    await expect(page.getByText('Up next: Superman, set 1 of 2')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Saving, resuming and ending
// ---------------------------------------------------------------------------

test.describe('saving, resuming and ending', () => {
  test('AC21: a failed save keeps the value, shows the error, and "Log set" retries', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await spin(page, 'Reps done').fill('7')
    await failWrites(page, true)
    await button(page, 'Log set').click()
    await expect(page.getByRole('alert')).toHaveText("Couldn't save this set on this device. Try again.")
    await expect(spin(page, 'Reps done')).toHaveValue('7')
    await failWrites(page, false)
    await button(page, 'Log set').click()
    await expect(heading(page, 'Rest')).toBeVisible()
  })

  test('AC21a: a failed rating shows the workout error and retries', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await button(page, 'Log set').click()
    await skipRest(page)
    await button(page, 'Log set').click()
    await expect(heading(page, 'How did Bodyweight Squat feel?')).toBeVisible()
    await failWrites(page, true)
    await button(page, 'Next exercise').click()
    await expect(page.getByRole('alert')).toHaveText("Couldn't save your workout on this device. Try again.")
    await failWrites(page, false)
    await button(page, 'Next exercise').click()
    await expect(heading(page, 'Rest')).toBeVisible()
  })

  test('AC22, AC40: a reload resumes at the next set with the same target, and at an unrated exercise', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await button(page, 'Log set').click()
    await expect(heading(page, 'Rest')).toBeVisible()
    await page.reload()
    await expect(heading(page, 'Bodyweight Squat')).toBeVisible()
    await expect(page.getByText('Set 2 of 2')).toBeVisible()
    await expect(target(page)).toHaveText('9 reps')
    await button(page, 'Log set').click()
    await expect(heading(page, 'How did Bodyweight Squat feel?')).toBeVisible()
    await page.reload()
    await expect(heading(page, 'How did Bodyweight Squat feel?')).toBeVisible()

    // A new tab lands in the same place.
    const other = await page.context().newPage()
    await other.goto('/workout')
    await expect(heading(other, 'How did Bodyweight Squat feel?')).toBeVisible()
  })

  test('AC23: ending with nothing logged discards the workout and keeps the next one', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await button(page, 'End workout').click()
    const d = dialog(page, 'End workout?')
    await expect(d).toContainText('Nothing is logged yet.')
    await expect(d.getByRole('button', { name: 'Keep going' })).toBeFocused()
    await d.getByRole('button', { name: 'Keep going' }).click()
    await expect(d).toHaveCount(0)
    await endWorkout(page)
    await expect(page).toHaveURL(/\/$/)
    await expect(button(page, 'Start workout')).toBeVisible()
    await expect(page.getByText('Next workout: Workout A: Push, legs and hips')).toBeVisible()
  })

  test('AC23-AC25: ending with sets keeps them; the summary cannot go back to the player', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await button(page, 'Log set').click()
    await skipRest(page)
    await button(page, 'End workout').click()
    await expect(dialog(page, 'End workout?')).toContainText("Sets you've logged are saved.")
    await dialog(page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
    await expect(heading(page, 'Workout done')).toBeVisible()
    await expect(page.getByText('Bodyweight Squat: 9 reps')).toBeVisible()

    // AC24
    await page.goBack()
    await expect(page).not.toHaveURL(/\/workout$/)
    await page.goto('/workout')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Next workout: Workout B: Push, legs and core')).toBeVisible()
  })

  test('AC29: a whole workout works offline and survives a reload', async ({ page, context }) => {
    await onboard(page, P1)
    // The service worker must control the page before going offline.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await page.reload()
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)
    await page.goto('/')
    await startWorkout(page)
    await repsSlot(page, [9, 9])
    await repsSlot(page, [6, 6])
    await repsSlot(page, [10, 10])
    await repsSlot(page, [12, 12])
    await timedSlot(page, 2, 20, { then: 'Finish workout' })
    await expect(heading(page, 'Workout done')).toBeVisible()
    await expect(levelChanges(page)).toHaveText(/Level up: Superman → Reverse Snow Angel/)
    await page.reload()
    await expect(heading(page, 'Workout done')).toBeVisible()
    await page.goto('/')
    await expect(page.getByText('Next workout: Workout B: Push, legs and core')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Progression
// ---------------------------------------------------------------------------

test.describe('progression', () => {
  test('AC27, AC32, AC39: a level up shows a card and the next Workout B uses Push-up at 6 reps', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await repsSlot(page, [9, 9])
    await repsSlot(page, [10, 10])
    const before = await calls(page)
    await endWorkout(page)
    await expect(heading(page, 'Workout done')).toBeVisible()
    const card = levelChanges(page)
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('Level up: Knee Push-up → Push-up')
    await expect(card).toContainText('Body rigid, chest to fist height from floor, full lockout.')
    expect((await calls(page)).vibrations).toBeGreaterThan(before.vibrations)

    await button(page, 'Done').click()
    await startWorkout(page)
    await repsSlot(page, [9, 9]) // Workout B squat
    await expect(heading(page, 'Push-up')).toBeVisible()
    await expect(target(page)).toHaveText('6 reps')
  })

  test('AC31, AC35: an ended-early exercise rated Easy raises the next target by 2', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await repsSlot(page, [9, 9], { rating: 'Easy' })
    await endWorkout(page)
    await button(page, 'Done').click()
    await startWorkout(page) // Workout B
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await button(page, 'Done').click()
    await startWorkout(page) // Workout A again
    await expect(heading(page, 'Bodyweight Squat')).toBeVisible()
    await expect(target(page)).toHaveText('11 reps')
  })

  test('AC33: missing by 3 at target_min drops a level, shown as "Next time"', async ({ page }) => {
    await onboard(page, P1)
    await startWorkout(page)
    await repsSlot(page, [9, 9])
    await repsSlot(page, [6, 3])
    await endWorkout(page)
    await expect(levelChanges(page)).toHaveText('Next time: Incline Push-up')
  })

  test('AC5, AC37: after 7+ days off, home welcomes the user back and targets are lighter', async ({ page }) => {
    await onboard(page, P1, '2026-12-01T09:00:00Z')
    await startWorkout(page)
    await repsSlot(page, [9, 9], { rating: 'Easy' }) // squat → 11
    await endWorkout(page)
    await expect(heading(page, 'Workout done')).toBeVisible()
    await newDay(page, '2026-12-03T09:00:00Z')
    await startWorkout(page) // Workout B
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await expect(heading(page, 'Workout done')).toBeVisible()

    await newDay(page, '2026-12-10T09:00:00Z')
    await expect(page.getByText("Welcome back. Today's targets are a bit lighter.")).toBeVisible()
    await startWorkout(page)
    await expect(heading(page, 'Bodyweight Squat')).toBeVisible()
    // 11 → floor(9.35) = 9
    await expect(target(page)).toHaveText('9 reps')
  })

  test('AC5, AC38: in week 5, home shows the deload note and every exercise has one set fewer', async ({ page }) => {
    await onboard(page, P1, '2026-12-01T09:00:00Z')
    await newDay(page, '2026-12-30T09:00:00Z')
    await expect(page.getByText('Deload week: one set fewer per exercise.')).toBeVisible()
    await expect(page.getByText("Welcome back. Today's targets are a bit lighter.")).toHaveCount(0)
    await startWorkout(page)
    await expect(page.getByText('Set 1 of 1')).toBeVisible()
  })
})
