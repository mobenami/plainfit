// E2E for specs/features/20261203-0853-onboarding-placement-test.md.
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context (empty IndexedDB) and sets up its own data
// through the app. Timers run on Playwright's clock.

import { expect, test, type BrowserContext, type Page } from '@playwright/test'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Records browser-API calls the spec requires (tone, vibration, wake lock) so
 * tests can assert them, and lets a test make IndexedDB writes fail (AC25).
 */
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

async function calls(page: Page) {
  // Safe: __calls is set by instrument()'s init script before any page script runs.
  return page.evaluate(
    () => (window as unknown as { __calls: { tones: number; vibrations: number; wakeLocks: number } }).__calls,
  )
}

const spin = (page: Page, name: string) => page.getByRole('spinbutton', { name })
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

async function start(page: Page) {
  await instrument(page)
  await page.clock.install()
  await page.goto('/')
  await expect(button(page, 'Start placement test')).toBeVisible()
}

async function doPushUps(page: Page, pushUps: number) {
  await button(page, 'Start placement test').click()
  await expect(heading(page, 'Push-ups')).toBeVisible()
  await spin(page, 'Push-ups done').fill(String(pushUps))
  await button(page, 'Next').click()
  await expect(heading(page, 'Squats in 60 seconds')).toBeVisible()
}

async function doSquats(page: Page, squats: number) {
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await expect(page.getByText("Time's up")).toBeVisible()
  await spin(page, 'Squats done').fill(String(squats))
  await button(page, 'Next').click()
  await expect(heading(page, 'Plank hold')).toBeVisible()
}

async function doPlank(page: Page, plankSec: number) {
  await button(page, 'Start').click()
  await page.clock.runFor(plankSec * 1000)
  await button(page, 'Stop').click()
  await expect(spin(page, 'Seconds held')).toHaveValue(String(plankSec))
}

/** The whole test from the intro to the result screen. */
async function onboard(page: Page, pushUps: number, squats: number, plankSec: number) {
  await doPushUps(page, pushUps)
  await doSquats(page, squats)
  await doPlank(page, plankSec)
  await button(page, 'See my program').click()
  await expect(heading(page, 'Your program')).toBeVisible()
}

async function dayList(page: Page, dayName: string) {
  const section = page.getByRole('region', { name: dayName })
  return section.getByRole('listitem').allTextContents()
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
// Routing and first run
// ---------------------------------------------------------------------------

test.describe('first run and routing', () => {
  test('AC4, AC5: a fresh install opens the intro', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/onboarding$/)
    await expect(page.getByRole('heading', { level: 1, name: 'PlainFit' })).toBeVisible()
    await expect(page.getByText('Bodyweight workouts at home.')).toBeVisible()
    await expect(
      page.getByText(
        'Three quick tests set your program and where you start: push-ups, squats in 60 seconds and a plank hold.',
      ),
    ).toBeVisible()
    await button(page, 'Start placement test').click()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)
  })

  for (const path of ['/onboarding/squats', '/onboarding/plank', '/onboarding/result']) {
    test(`AC6: ${path} without earlier answers redirects to the intro`, async ({ page }) => {
      await page.goto(path)
      await expect(page).toHaveURL(/\/onboarding$/)
      await expect(button(page, 'Start placement test')).toBeVisible()
    })
  }

  test('AC7: with a saved program, onboarding routes redirect to home', async ({ page }) => {
    await start(page)
    await onboard(page, 3, 25, 40)
    for (const path of ['/onboarding', '/onboarding/push-ups', '/onboarding/squats', '/onboarding/plank']) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/$/)
      await expect(page.getByText('Next workout: Workout A: Push, legs and hips')).toBeVisible()
    }
  })

  test('AC8: reloading on squats or plank restarts the test with nothing saved', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await page.reload()
    await expect(page).toHaveURL(/\/onboarding$/)

    await doPushUps(page, 3)
    await doSquats(page, 25)
    await page.reload()
    await expect(page).toHaveURL(/\/onboarding$/)

    // Nothing was saved: home still redirects to the intro.
    await page.goto('/')
    await expect(page).toHaveURL(/\/onboarding$/)
  })

  test('AC8: reloading on push-ups stays there with the stepper at 0', async ({ page }) => {
    await start(page)
    await button(page, 'Start placement test').click()
    await spin(page, 'Push-ups done').fill('12')
    await page.reload()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)
    await expect(spin(page, 'Push-ups done')).toHaveValue('0')
  })
})

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

test.describe('push-ups step', () => {
  test('AC9, AC11: instruction, cue, Next and Back', async ({ page }) => {
    await start(page)
    await button(page, 'Start placement test').click()
    await expect(heading(page, 'Push-ups')).toBeVisible()
    await expect(
      page.getByText(
        "Do as many full push-ups as you can in one set. Stop when your form breaks. If you can't do one, leave it at 0.",
      ),
    ).toBeVisible()
    await expect(page.getByText('Body rigid, chest to fist height from floor, full lockout.')).toBeVisible()

    await page.getByRole('link', { name: 'Back' }).click()
    await expect(page).toHaveURL(/\/onboarding$/)
    await button(page, 'Start placement test').click()

    await spin(page, 'Push-ups done').fill('7')
    await button(page, 'Next').click()
    await expect(page).toHaveURL(/\/onboarding\/squats$/)
  })

  test('AC10: the stepper starts at 0 and stays within 0–999', async ({ page }) => {
    await start(page)
    await button(page, 'Start placement test').click()
    const input = spin(page, 'Push-ups done')
    await expect(input).toHaveValue('0')
    await button(page, 'Decrease').click()
    await expect(input).toHaveValue('0')
    await button(page, 'Increase').click()
    await button(page, 'Increase').click()
    await expect(input).toHaveValue('2')
    await button(page, 'Decrease').click()
    await expect(input).toHaveValue('1')
    await input.fill('1500')
    await expect(input).toHaveValue('999')
    await button(page, 'Increase').click()
    await expect(input).toHaveValue('999')
    await input.fill('-3')
    await expect(input).toHaveValue('0')
  })
})

test.describe('squats step', () => {
  test('AC12–AC15: countdown from 60 s, tone and vibration at 0, then the count', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await expect(
      page.getByText(
        'Do as many bodyweight squats as you can in 60 seconds. Rest if you need to; the clock keeps running.',
      ),
    ).toBeVisible()
    await expect(
      page.getByText('Feet shoulder width, hips below knees if comfortable, heels down.'),
    ).toBeVisible()

    await button(page, 'Start timer').click()
    const timer = page.getByRole('timer', { name: 'Time left' })
    await expect(timer).toHaveText('60 s')
    await expect(button(page, 'Stop')).toBeVisible()
    expect((await calls(page)).wakeLocks).toBeGreaterThan(0)
    await page.clock.runFor(1_000)
    await expect(timer).toHaveText('59 s')

    await page.clock.runFor(59_000)
    await expect(timer).toHaveText('0 s')
    await expect(page.getByText("Time's up")).toBeVisible()
    const after = await calls(page)
    expect(after.tones).toBe(1)
    expect(after.vibrations).toBe(1)
    await expect(spin(page, 'Squats done')).toHaveValue('0')
    await expect(button(page, 'Restart timer')).toBeVisible()
    await expect(button(page, 'Next')).toBeVisible()

    await button(page, 'Restart timer').click()
    await expect(timer).toHaveText('60 s')
  })

  test('AC14: Stop before 0 s ends the countdown without the tone', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await button(page, 'Start timer').click()
    await page.clock.runFor(20_000)
    await button(page, 'Stop').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('40 s')
    await expect(page.getByText("Time's up")).toHaveCount(0)
    expect((await calls(page)).tones).toBe(0)
    await expect(spin(page, 'Squats done')).toBeVisible()
  })

  test('AC15, AC16, AC20: Next goes to plank; Back keeps earlier values', async ({ page }) => {
    await start(page)
    await doPushUps(page, 4)
    await doSquats(page, 22)
    await expect(page).toHaveURL(/\/onboarding\/plank$/)

    await page.getByRole('link', { name: 'Back' }).click()
    await expect(page).toHaveURL(/\/onboarding\/squats$/)
    await expect(spin(page, 'Squats done')).toHaveValue('22')

    await page.getByRole('link', { name: 'Back' }).click()
    await expect(page).toHaveURL(/\/onboarding\/push-ups$/)
    await expect(spin(page, 'Push-ups done')).toHaveValue('4')
  })

  test('AC18a: the countdown keeps real time when the page is throttled', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await button(page, 'Start timer').click()
    // fastForward jumps the clock and fires due timers at most once, like a
    // hidden tab or locked phone.
    await page.clock.fastForward(20_000)
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('40 s')
    await page.clock.fastForward(60_000)
    await expect(page.getByText("Time's up")).toBeVisible()
  })
})

test.describe('plank step', () => {
  test('AC17–AC19: stopwatch from 0 s, Stop prefills whole seconds, Restart', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await doSquats(page, 25)
    await expect(
      page.getByText(
        'Hold a forearm plank as long as you can with good form. Tap Stop when your hips drop or you need to rest.',
      ),
    ).toBeVisible()
    await expect(page.getByText('Forearms and toes, squeeze glutes, ribs down.')).toBeVisible()

    const wakeLocksBefore = (await calls(page)).wakeLocks
    await button(page, 'Start').click()
    const timer = page.getByRole('timer', { name: 'Time held' })
    await expect(timer).toHaveText('0 s')
    await expect.poll(async () => (await calls(page)).wakeLocks).toBeGreaterThan(wakeLocksBefore)
    await page.clock.runFor(47_800)
    await expect(timer).toHaveText('47 s')
    await button(page, 'Stop').click()
    await expect(spin(page, 'Seconds held')).toHaveValue('47')
    await expect(button(page, 'See my program')).toBeVisible()

    await button(page, 'Restart').click()
    await expect(timer).toHaveText('0 s')
    await expect(button(page, 'Stop')).toBeVisible()
  })

  test('AC18a: the stopwatch keeps real time when the page is throttled', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await doSquats(page, 25)
    await button(page, 'Start').click()
    await page.clock.fastForward(20_000)
    await expect(page.getByRole('timer', { name: 'Time held' })).toHaveText('20 s')
  })

  test('AC25: a failed save shows the error, keeps values, and Try again saves', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await doSquats(page, 25)
    await doPlank(page, 40)

    // Safe: __failWrites is the test-only flag defined by instrument().
    await page.evaluate(() => {
      ;(window as unknown as { __failWrites: boolean }).__failWrites = true
    })
    await button(page, 'See my program').click()
    await expect(page.getByRole('alert')).toHaveText(
      "Couldn't save your results on this device. Try again.",
    )
    await expect(page).toHaveURL(/\/onboarding\/plank$/)
    await expect(spin(page, 'Seconds held')).toHaveValue('40')

    await page.evaluate(() => {
      ;(window as unknown as { __failWrites: boolean }).__failWrites = false
    })
    await button(page, 'Try again').click()
    await expect(heading(page, 'Your program')).toBeVisible()
    await expect(page.getByText('Plank: 40 s')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Assignment, result, home, persistence
// ---------------------------------------------------------------------------

test.describe('result and home', () => {
  test('AC20, AC23, AC26–AC30: 3/25/40 gets Beginner Full Body, saved and shown on home', async ({ page }) => {
    await start(page)
    await doPushUps(page, 3)
    await doSquats(page, 25)
    await button(page, 'Start').click()
    await page.clock.runFor(38_000)
    await button(page, 'Stop').click()
    await spin(page, 'Seconds held').fill('40')
    await button(page, 'See my program').click()

    await expect(page).toHaveURL(/\/onboarding\/result$/)
    await expect(heading(page, 'Your program')).toBeVisible()
    await expect(page.getByText('Beginner Full Body')).toBeVisible()
    await expect(
      page.getByText('2 sets, moderate reps, 60 s rest. Build the habit and learn the movements.'),
    ).toBeVisible()
    await expect(page.getByText('3 days a week · about 20 min')).toBeVisible()
    await expect(page.getByText('Push-ups: 3')).toBeVisible()
    await expect(page.getByText('Squats in 60 s: 25')).toBeVisible()
    await expect(page.getByText('Plank: 40 s')).toBeVisible()
    expect(await dayList(page, 'Workout A: Push, legs and hips')).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Glute Bridge',
      'Superman',
      'Plank',
    ])
    expect(await dayList(page, 'Workout B: Push, legs and core')).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Calf Raise',
      'Superman',
      'Dead Bug',
      'Knee Side Plank',
    ])

    // AC29: the result survives a reload.
    await page.reload()
    await expect(page.getByText('Push-ups: 3')).toBeVisible()

    await button(page, 'Go to home').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { level: 1, name: 'PlainFit' })).toBeVisible()
    await expect(page.getByText('Beginner Full Body')).toBeVisible()
    await expect(page.getByText('Next workout: Workout A: Push, legs and hips')).toBeVisible()
    // Milestone 3 (workout player spec AC1) adds "Start workout" to home; the
    // Hebrew language support spec (AC5, as amended) adds the language button.
    await expect(page.getByRole('button')).toHaveCount(2)
    await expect(button(page, 'Start workout')).toBeVisible()
    await expect(button(page, 'עברית')).toBeVisible()
  })

  const rows = [
    {
      input: [0, 0, 0],
      program: 'Beginner Full Body',
      minutes: 20,
      dayA: ['Chair-assisted Squat', 'Incline Push-up', 'Glute Bridge', 'Superman', 'Knee Plank'],
    },
    {
      input: [6, 20, 30],
      program: 'Intermediate Full Body',
      minutes: 30,
      dayA: ['Push-up', 'Bodyweight Squat', 'Prone Y-T-W', 'Single-leg Glute Bridge', 'Plank', 'Mountain Climbers'],
    },
    {
      input: [25, 45, 90],
      program: 'Advanced Full Body',
      minutes: 40,
      dayA: [
        'Decline Push-up',
        'Bulgarian Split Squat',
        'Table Inverted Row',
        'Elevated Single-leg Hip Thrust',
        'Long-lever Plank',
        'Burpee',
      ],
    },
  ] as const

  for (const row of rows) {
    test(`AC21: ${row.input.join('/')} → ${row.program}`, async ({ page }) => {
      await start(page)
      await onboard(page, row.input[0], row.input[1], row.input[2])
      await expect(page.getByText(row.program)).toBeVisible()
      await expect(page.getByText(`3 days a week · about ${row.minutes} min`)).toBeVisible()
      expect(await dayList(page, 'Workout A: Push, legs and hips')).toEqual([...row.dayA])
    })
  }

  test('AC31: a new tab after onboarding opens home, not the test', async ({ page, context }) => {
    await start(page)
    await onboard(page, 10, 30, 60)
    const second = await context.newPage()
    await second.goto('/')
    await expect(second).toHaveURL(/\/$/)
    await expect(second.getByText('Intermediate Full Body')).toBeVisible()
    await expect(second.getByText('Next workout: Workout A: Push, legs and hips')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Offline
// ---------------------------------------------------------------------------

test.describe('offline', () => {
  test('AC2, AC24: the whole test works offline after the first visit', async ({ page, context }) => {
    await instrument(page)
    await cacheApp(page)
    await page.clock.install()
    await goOffline(context)
    await page.goto('/')
    await expect(page).toHaveURL(/\/onboarding$/)
    await onboard(page, 3, 25, 40)
    await expect(page.getByText('Beginner Full Body')).toBeVisible()
    expect(await dayList(page, 'Workout A: Push, legs and hips')).toEqual([
      'Bodyweight Squat',
      'Knee Push-up',
      'Glute Bridge',
      'Superman',
      'Plank',
    ])
  })

  test('AC31: relaunching offline opens home with the saved program', async ({ page, context }) => {
    await instrument(page)
    await cacheApp(page)
    await page.clock.install()
    await page.goto('/')
    await onboard(page, 10, 30, 60)
    await goOffline(context)
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText('Intermediate Full Body')).toBeVisible()
    await expect(page.getByText('Next workout: Workout A: Push, legs and hips')).toBeVisible()
  })
})
