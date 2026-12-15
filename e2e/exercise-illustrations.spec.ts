// E2E for specs/features/20261209-0730-exercise-illustrations.md (amended 2026-12-09).
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context (empty IndexedDB) and sets up its own data
// through the app. Dates and timers run on Playwright's clock, in UTC.

import { expect, test, type Locator, type Page } from '@playwright/test'
import catalog from '../src/data/catalog/catalog.json' with { type: 'json' }

test.use({ timezoneId: 'UTC' })

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name })
const spin = (page: Page, name: string) => page.getByRole('spinbutton', { name })
const target = (page: Page) => page.getByTestId('set-target')
const demo = (page: Page, exercise: string) => page.getByRole('img', { name: `How to do ${exercise}`, exact: true })
const anyDemo = (page: Page) => page.getByRole('img', { name: /^How to do / })
const thumbnails = (scope: Page | Locator) => scope.getByTestId('exercise-thumbnail')

/** The catalog slug of an exercise, by its name ("Prone Y-T-W" → prone_ytw). */
function slug(name: string): string {
  const exercise = catalog.exercises.find((e) => e.name === name)
  if (!exercise) throw new Error(`No catalog exercise named ${name}`)
  return exercise.slug
}

type Placement = { pushUps: number; squats: number; plank: number }
// Assumed test data: push-ups 3, squats 10, plank 15 → beginner program.
const BEGINNER: Placement = { pushUps: 3, squats: 10, plank: 15 }
const STRONGER: Placement = { pushUps: 14, squats: 30, plank: 40 }
const WORKOUT_A = 'Workout A: Push, legs and hips'
const WORKOUT_B = 'Workout B: Push, legs and core'

/** Answers the three placement steps (onboarding or retest), up to the plank's submit button. */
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

/** Runs onboarding with every type selected and stops on the placement result. */
async function placeOnResult(page: Page, p: Placement = BEGINNER) {
  await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await answerSteps(page, p)
  await button(page, 'See my program').click()
  await expect(h1(page, 'Your program')).toBeVisible()
}

async function onboard(page: Page, p: Placement = BEGINNER) {
  await placeOnResult(page, p)
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

async function startWorkout(page: Page) {
  await button(page, 'Start workout').click()
  await expect(target(page)).toBeVisible()
}

async function skipRest(page: Page) {
  await expect(h1(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

/**
 * Logs every set of the current exercise at its target (timed sets run to the
 * end, each side), rates it Good and moves on: rest is skipped, the last
 * exercise finishes the workout.
 */
async function finishExercise(page: Page) {
  for (;;) {
    if (await button(page, 'Start').isVisible()) {
      await button(page, 'Start').click()
      await page.clock.runFor(120_000)
      if (await button(page, 'Start').isVisible()) {
        await button(page, 'Start').click() // the right side of a per-side hold
        await page.clock.runFor(120_000)
      }
    }
    await button(page, 'Log set').click()
    await expect(h1(page, /^(Rest|How did .* feel\?)$/)).toBeVisible()
    if (await h1(page, /^How did .* feel\?$/).isVisible()) break
    await button(page, 'Skip rest').click()
    await expect(target(page)).toBeVisible()
  }
  if (await button(page, 'Finish workout').isVisible()) {
    await button(page, 'Finish workout').click()
    await expect(h1(page, 'Workout done')).toBeVisible()
    return
  }
  await button(page, 'Next exercise').click()
  await skipRest(page)
  await expect(target(page)).toBeVisible()
}

/** Ends the workout in progress from its set screen and lands on the summary. */
async function endWorkout(page: Page) {
  await button(page, 'End workout').click()
  await page.getByRole('dialog', { name: 'End workout?' }).getByRole('button', { name: 'End workout' }).click()
  await expect(h1(page, 'Workout done')).toBeVisible()
}

/**
 * Plays Workout A for the summary criteria: Bodyweight Squat at a high count
 * (a level up), one Knee Push-up set, "Too hard / pain" to Incline Push-up, one
 * Incline Push-up set, then ends.
 */
async function levelUpAndSwitch(page: Page) {
  await startWorkout(page)
  await expect(h1(page, 'Bodyweight Squat')).toBeVisible()
  for (let set = 0; set < 2; set++) {
    await spin(page, 'Reps done').fill('40')
    await button(page, 'Log set').click()
    if (set === 0) await skipRest(page)
  }
  await button(page, 'Next exercise').click()
  await skipRest(page)
  await expect(h1(page, 'Knee Push-up')).toBeVisible()
  await button(page, 'Log set').click()
  await skipRest(page)
  await button(page, 'Too hard / pain').click()
  await button(page, 'Switch to easier').click()
  await expect(h1(page, 'Incline Push-up')).toBeVisible()
  await button(page, 'Log set').click()
  await expect(h1(page, /^(Rest|How did Incline Push-up feel\?)$/)).toBeVisible()
  if (await h1(page, 'How did Incline Push-up feel?').isVisible()) await button(page, 'Next exercise').click()
  await skipRest(page)
  await endWorkout(page)
}

/** The page is controlled by the service worker, then goes offline. */
async function goOffline(page: Page, context: import('@playwright/test').BrowserContext) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await context.setOffline(true)
}

/** Each list item has one thumbnail for its own exercise, and its text is just the name (AC9). */
async function expectThumbnailPerItem(items: Locator, names: string[]) {
  await expect(items).toHaveCount(names.length)
  for (const [index, name] of names.entries()) {
    const item = items.nth(index)
    await expect(thumbnails(item)).toHaveCount(1)
    await expect(thumbnails(item)).toBeVisible()
    await expect(thumbnails(item)).toHaveAttribute('data-exercise', slug(name))
  }
}

async function expectAnimating(image: Locator) {
  await expect(image.locator('animate').first()).toBeAttached()
  expect(await image.evaluate((svg) => (svg as SVGSVGElement).animationsPaused())).toBe(false)
}

async function box(locator: Locator) {
  const b = await locator.boundingBox()
  if (!b) throw new Error('Element has no box')
  return b
}

/** The largest computed font size among visible text on the page. */
async function largestFontSize(page: Page) {
  return page.evaluate(() => {
    let largest = 0
    for (const element of document.querySelectorAll('main *')) {
      const own = [...element.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())
      const rect = element.getBoundingClientRect()
      if (own && rect.width > 0 && rect.height > 0) {
        largest = Math.max(largest, parseFloat(getComputedStyle(element).fontSize))
      }
    }
    return largest
  })
}

// ---------------------------------------------------------------------------
// Lists (AC4, AC5, AC9)
// ---------------------------------------------------------------------------

test.describe('thumbnails in lists', () => {
  test('AC4, AC9: home shows a thumbnail before each next-workout exercise, names unchanged', async ({ page }) => {
    await onboard(page)
    const items = page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem')
    const names = (await items.allTextContents()).map((t) => t.replace(/ New$/, ''))
    expect(names[0]).toBe('Bodyweight Squat')
    await expectThumbnailPerItem(items, names)
    // The thumbnail comes before the name: nothing but the thumbnail precedes the text.
    const textBeforeThumbnail = await items.first().evaluate((li) => {
      const thumb = li.querySelector('[data-testid="exercise-thumbnail"]')
      const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT)
      const firstText = walker.nextNode()
      return !thumb || !firstText || !(thumb.compareDocumentPosition(firstText) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    expect(textBeforeThumbnail).toBe(false)
  })

  test('AC4: the "New" tag stays after the name of a changed variant', async ({ page }) => {
    await onboard(page)
    await levelUpAndSwitch(page)
    await button(page, 'Done').click()
    // The squat chain levelled up and its new variant was never logged, so it is tagged.
    const items = page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem')
    const tagged = items.filter({ hasText: / New$/ })
    await expect(tagged).toHaveCount(1)
    const name = ((await tagged.textContent()) ?? '').replace(/ New$/, '')
    expect(name).not.toBe('Bodyweight Squat')
    await expect(thumbnails(tagged)).toHaveAttribute('data-exercise', slug(name))
    // The tag follows the name: the item's text is "<name> New".
    await expect(tagged).toHaveText(`${name} New`)
  })

  test('AC5: the placement result day lists show a thumbnail per exercise', async ({ page }) => {
    await placeOnResult(page)
    for (const day of [WORKOUT_A, WORKOUT_B]) {
      const items = page.getByRole('region', { name: day }).getByRole('listitem')
      await expectThumbnailPerItem(items, await items.allTextContents())
    }
  })

  test('AC5: the retest result day lists show the new variants with thumbnails', async ({ page }) => {
    await onboard(page)
    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await answerSteps(page, STRONGER)
    await button(page, 'See my results').click()
    await expect(h1(page, 'Retest results')).toBeVisible()
    const dayA = page.getByRole('region', { name: /^Workout A: / }).getByRole('listitem')
    const names = await dayA.allTextContents()
    expect(names).toContain('Push-up')
    await expectThumbnailPerItem(dayA, names)
  })
})

// ---------------------------------------------------------------------------
// Workout set screen (AC6, AC10-AC17)
// ---------------------------------------------------------------------------

test.describe('set screen demo', () => {
  test('AC10, AC11, AC13: the demo shows between the level and the target and loops', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    const image = demo(page, 'Bodyweight Squat')
    await expect(image).toBeVisible()
    const level = await box(page.getByText(/^Level \d+$/))
    const picture = await box(image)
    const targetBox = await box(target(page))
    expect(picture.y).toBeGreaterThanOrEqual(level.y + level.height - 1)
    expect(picture.y + picture.height).toBeLessThanOrEqual(targetBox.y + 1)
    await expectAnimating(image)
  })

  test('AC10: after "Too hard / pain" the demo shows the easier variant', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    await finishExercise(page) // Bodyweight Squat
    await expect(demo(page, 'Knee Push-up')).toBeVisible()
    await button(page, 'Too hard / pain').click()
    await button(page, 'Switch to easier').click()
    await expect(demo(page, 'Incline Push-up')).toBeVisible()
    await expect(demo(page, 'Knee Push-up')).toHaveCount(0)
  })

  test('AC14: "Pause demo" freezes it, "Play demo" resumes, and the next set starts playing', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    const image = demo(page, 'Bodyweight Squat')
    const pause = button(page, 'Pause demo')
    await expect(pause).toHaveAttribute('aria-pressed', 'false')
    await pause.click()
    const play = button(page, 'Play demo')
    await expect(play).toHaveAttribute('aria-pressed', 'true')
    expect(await image.evaluate((svg) => (svg as SVGSVGElement).animationsPaused())).toBe(true)
    await play.click()
    await expect(button(page, 'Pause demo')).toHaveAttribute('aria-pressed', 'false')
    expect(await image.evaluate((svg) => (svg as SVGSVGElement).animationsPaused())).toBe(false)

    await button(page, 'Pause demo').click()
    await button(page, 'Log set').click()
    await skipRest(page)
    await expect(page.getByText('Set 2 of 2')).toBeVisible()
    await expect(button(page, 'Pause demo')).toHaveAttribute('aria-pressed', 'false')
    await expectAnimating(demo(page, 'Bodyweight Squat'))
  })

  test('AC16, AC17: the demo stays through a timed set, which keeps exact time', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    for (let i = 0; i < 4; i++) await finishExercise(page)
    const name = (await h1(page, /Plank/).textContent()) ?? ''
    await expect(demo(page, name)).toBeVisible()
    await expect(target(page)).toHaveText(/^\d+ s$/)
    const seconds = Number((await target(page).textContent())?.replace(' s', ''))
    await button(page, 'Start').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toBeVisible()
    await expect(demo(page, name)).toBeVisible()
    await page.clock.runFor((seconds - 1) * 1000)
    await expect(page.getByText("Time's up")).toHaveCount(0)
    await page.clock.runFor(1_000)
    await expect(page.getByText("Time's up")).toBeVisible()
    await expect(demo(page, name)).toBeVisible()
  })

  test('AC16: the demo shows on each side of a per-side hold', async ({ page }) => {
    await onboard(page)
    // Play Workout A, then reach Workout B's per-side hold.
    await startWorkout(page)
    for (let i = 0; i < 5; i++) await finishExercise(page)
    await button(page, 'Done').click()
    await startWorkout(page)
    while (!(await page.getByText('Left side').isVisible())) await finishExercise(page)
    const name = (await h1(page, /.+/).textContent()) ?? ''
    await expect(demo(page, name)).toBeVisible()
    await button(page, 'Start').click()
    await page.clock.runFor(120_000)
    await expect(page.getByText('Right side')).toBeVisible()
    await expect(demo(page, name)).toBeVisible()
  })

  test('AC6, AC16: rest shows the up-next thumbnail; rest, rating and summary show no demo', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    await button(page, 'Log set').click()
    await expect(h1(page, 'Rest')).toBeVisible()
    const upNext = page.getByText('Up next: Bodyweight Squat, set 2 of 2', { exact: true })
    await expect(thumbnails(upNext)).toHaveAttribute('data-exercise', 'bodyweight_squat')
    await expect(anyDemo(page)).toHaveCount(0)
    await button(page, 'Skip rest').click()
    await button(page, 'Log set').click()
    await expect(h1(page, 'How did Bodyweight Squat feel?')).toBeVisible()
    await expect(anyDemo(page)).toHaveCount(0)
    await button(page, 'Next exercise').click()
    await expect(h1(page, 'Rest')).toBeVisible()
    await expect(thumbnails(page.getByText(/^Up next: Knee Push-up, set 1 of \d+$/))).toHaveAttribute(
      'data-exercise',
      'knee_push_up',
    )
    await skipRest(page)
    await endWorkout(page)
    await expect(anyDemo(page)).toHaveCount(0)
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('AC15: the set screen demo is a still image with no pause button', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    const image = demo(page, 'Bodyweight Squat')
    await expect(image).toBeVisible()
    await expect(image.locator('animate')).toHaveCount(0)
    await expect(button(page, 'Pause demo')).toHaveCount(0)
  })

  test('AC15, AC17a: a test step demo is still too', async ({ page }) => {
    await page.goto('/')
    await button(page, 'Start placement test').click()
    await expect(demo(page, 'Push-up')).toBeVisible()
    await expect(demo(page, 'Push-up').locator('animate')).toHaveCount(0)
    await expect(button(page, 'Pause demo')).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------
// Placement test steps (AC17a-AC17c)
// ---------------------------------------------------------------------------

test.describe('placement test step demos', () => {
  test('AC17a, AC17b: onboarding steps show their demo in every state', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
    await page.goto('/')
    await button(page, 'Start placement test').click()

    await expect(h1(page, 'Push-ups')).toBeVisible()
    await expect(demo(page, 'Push-up')).toBeVisible()
    await expect(button(page, 'Pause demo')).toBeVisible()
    await spin(page, 'Push-ups done').fill('3')
    await expect(demo(page, 'Push-up')).toBeVisible()
    await button(page, 'Next').click()

    await expect(h1(page, 'Squats in 60 seconds')).toBeVisible()
    await expect(demo(page, 'Bodyweight Squat')).toBeVisible()
    await button(page, 'Start timer').click()
    await expect(page.getByRole('timer', { name: 'Time left' })).toHaveText('60 s')
    await expect(demo(page, 'Bodyweight Squat')).toBeVisible()
    await page.clock.runFor(60_000)
    await expect(page.getByText("Time's up")).toBeVisible()
    await expect(demo(page, 'Bodyweight Squat')).toBeVisible()
    await spin(page, 'Squats done').fill('10')
    await expect(demo(page, 'Bodyweight Squat')).toBeVisible()
    await button(page, 'Next').click()

    await expect(h1(page, 'Plank hold')).toBeVisible()
    await expect(demo(page, 'Plank')).toBeVisible()
    await button(page, 'Start').click()
    await expect(page.getByRole('timer', { name: 'Time held' })).toBeVisible()
    await expect(demo(page, 'Plank')).toBeVisible()
    await page.clock.runFor(15_000)
    await button(page, 'Stop').click()
    await expect(spin(page, 'Seconds held')).toBeVisible()
    await expect(demo(page, 'Plank')).toBeVisible()
    // AC17c: the step's own labels are unchanged.
    await expect(button(page, 'See my program')).toBeVisible()
  })

  test('AC17a: the retest steps show the same demos', async ({ page }) => {
    await onboard(page)
    await page.goto('/retest')
    await button(page, 'Start retest').click()
    await expect(demo(page, 'Push-up')).toBeVisible()
    await spin(page, 'Push-ups done').fill('5')
    await button(page, 'Next').click()
    await expect(demo(page, 'Bodyweight Squat')).toBeVisible()
    await button(page, 'Start timer').click()
    await page.clock.runFor(60_000)
    await spin(page, 'Squats done').fill('12')
    await button(page, 'Next').click()
    await expect(demo(page, 'Plank')).toBeVisible()
  })

  test('AC17a: a test run from "Your exercises" shows its demo', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
    await page.goto('/')
    await page.getByRole('link', { name: 'Choose exercise types' }).click()
    // The screen opens with nothing checked: choose Squat and Plank, leave Push out.
    for (const type of ['Squat', 'Plank']) {
      await page.getByRole('group', { name: type, exact: true }).getByRole('checkbox', { name: 'Automatic', exact: true }).check()
    }
    await button(page, 'Next').click()
    await button(page, 'Start timer').click()
    await page.clock.runFor(60_000)
    await spin(page, 'Squats done').fill('10')
    await button(page, 'Next').click()
    await button(page, 'Start').click()
    await page.clock.runFor(15_000)
    await button(page, 'Stop').click()
    await button(page, 'See my program').click()
    await button(page, 'Go to home').click()
    await page.getByRole('link', { name: 'Exercises' }).click()
    await page.getByRole('group', { name: 'Push', exact: true }).getByRole('checkbox', { name: 'Automatic', exact: true }).check()
    await button(page, 'Next').click()
    await expect(h1(page, 'Push-ups')).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/exercises/push-ups')
    await expect(demo(page, 'Push-up')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// Summary and history (AC7, AC8)
// ---------------------------------------------------------------------------

test.describe('summary and history thumbnails', () => {
  test('AC7, AC8: summary lines and level-change cards show their exercise', async ({ page }) => {
    await onboard(page)
    await levelUpAndSwitch(page)
    const line = (text: RegExp) => page.getByRole('listitem').filter({ hasText: text })
    await expect(thumbnails(line(/^Bodyweight Squat: 40, 40 reps$/))).toHaveAttribute('data-exercise', 'bodyweight_squat')
    await expect(thumbnails(line(/^Knee Push-up: \d+ reps$/))).toHaveAttribute('data-exercise', 'knee_push_up')
    await expect(thumbnails(line(/^Incline Push-up: \d+ reps$/))).toHaveAttribute('data-exercise', 'incline_push_up')

    const cards = page.getByTestId('level-change')
    const levelUp = cards.filter({ hasText: /^Level up: Bodyweight Squat → / })
    const title = (await levelUp.getByText(/^Level up: Bodyweight Squat → /).textContent()) ?? ''
    const next = title.split('→ ')[1]?.trim() ?? ''
    expect(next).not.toBe('')
    await expect(thumbnails(levelUp)).toHaveAttribute('data-exercise', slug(next))
    await expect(thumbnails(cards.filter({ hasText: 'Next time: Incline Push-up' }))).toHaveAttribute(
      'data-exercise',
      'incline_push_up',
    )
  })

  test('AC7: a workout with no sets shows "No sets logged." and no line thumbnail', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    await button(page, 'Too hard / pain').click()
    await button(page, 'Switch to easier').click()
    await expect(target(page)).toBeVisible()
    await endWorkout(page)
    await expect(page.getByText('No sets logged.')).toBeVisible()
    await expect(thumbnails(page.getByText('No sets logged.'))).toHaveCount(0)
    // The only thumbnail is the level-change card's (AC8).
    await expect(thumbnails(page.getByRole('main'))).toHaveCount(1)
    await expect(thumbnails(page.getByTestId('level-change'))).toHaveCount(1)
  })

  test('AC7, AC8: the history detail shows the same thumbnails', async ({ page }) => {
    await onboard(page)
    await levelUpAndSwitch(page)
    await button(page, 'Done').click()
    await page.goto('/history')
    await page.getByRole('link', { name: `${WORKOUT_A} · Dec 1` }).click()
    await expect(h1(page, WORKOUT_A)).toBeVisible()
    const line = page.getByRole('listitem').filter({ hasText: /^Incline Push-up: \d+ reps$/ })
    await expect(thumbnails(line)).toHaveAttribute('data-exercise', 'incline_push_up')
    await expect(thumbnails(page.getByTestId('level-change').filter({ hasText: 'Next time: Incline Push-up' }))).toHaveAttribute(
      'data-exercise',
      'incline_push_up',
    )
  })
})

// ---------------------------------------------------------------------------
// Layout at 360 × 640 (AC12, AC17b, AC21)
// ---------------------------------------------------------------------------

test.describe('layout on a small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } })

  test('AC12, AC21: on a reps set the target and the pinned "Log set" are visible; the target is the largest text', async ({
    page,
  }) => {
    await onboard(page)
    await startWorkout(page)
    await expect(target(page)).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Log set')).toBeInViewport({ ratio: 1 })
    const targetSize = await target(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    expect(targetSize).toBe(await largestFontSize(page))
    // Pinned: still in view after scrolling to the end of the content.
    await page.mouse.wheel(0, 2000)
    await expect(button(page, 'Log set')).toBeInViewport({ ratio: 1 })
  })

  test('AC12: a running countdown scrolls into view above the pinned actions', async ({ page }) => {
    await onboard(page)
    await startWorkout(page)
    for (let i = 0; i < 4; i++) await finishExercise(page)
    await expect(h1(page, /Plank/)).toBeVisible()
    await button(page, 'Start').click()
    const timer = page.getByRole('timer', { name: 'Time left' })
    await expect(timer).toBeVisible()
    await expect
      .poll(async () => {
        const t = await box(timer)
        const stop = await box(button(page, 'Stop'))
        const tooHard = await box(button(page, 'Too hard / pain'))
        return t.y >= 0 && t.y + t.height <= Math.min(stop.y, tooHard.y)
      })
      .toBe(true)
    await expect(button(page, 'Stop')).toBeInViewport({ ratio: 1 })
  })

  test('AC17b: on a test step the running timer and "Stop" are visible', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
    await page.goto('/')
    await button(page, 'Start placement test').click()
    await spin(page, 'Push-ups done').fill('3')
    await button(page, 'Next').click()
    await button(page, 'Start timer').click()
    const timer = page.getByRole('timer', { name: 'Time left' })
    await expect(timer).toBeInViewport({ ratio: 1 })
    await expect(button(page, 'Stop')).toBeInViewport({ ratio: 1 })
    const t = await box(timer)
    expect(t.y + t.height).toBeLessThanOrEqual((await box(button(page, 'Stop'))).y)
    const timerSize = await timer.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    expect(timerSize).toBe(await largestFontSize(page))
  })

  test('AC21: home content scrolls under the pinned "Start workout"; dialogs stay above it', async ({ page }) => {
    await onboard(page)
    await expect(button(page, 'Start workout')).toBeInViewport({ ratio: 1 })
    await page.mouse.wheel(0, 2000)
    await expect(button(page, 'Start workout')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('link', { name: 'History' })).toBeInViewport()
    await startWorkout(page)
    await button(page, 'End workout').click()
    const dialog = page.getByRole('dialog', { name: 'End workout?' })
    await dialog.getByRole('button', { name: 'Keep going' }).click()
    await expect(dialog).toHaveCount(0)
  })
})

// ---------------------------------------------------------------------------
// Offline (AC18)
// ---------------------------------------------------------------------------

test.describe('offline', () => {
  test('AC18: thumbnails and demos show offline, including a variant not reached yet', async ({ page, context }) => {
    await onboard(page)
    await goOffline(page, context)
    await page.goto('/')
    const homeThumbs = thumbnails(page.getByRole('list', { name: 'Next workout exercises' }))
    await expect(homeThumbs.first()).toBeVisible()
    for (const thumb of await homeThumbs.all()) await expect(thumb).toBeVisible()

    await levelUpAndSwitch(page) // offline: summary with a level-up card for a new variant
    for (const thumb of await thumbnails(page.getByRole('main')).all()) await expect(thumb).toBeVisible()
    await button(page, 'Done').click()
    await startWorkout(page)
    await expect(anyDemo(page)).toBeVisible()
    await button(page, 'Log set').click()
    await expect(h1(page, 'Rest')).toBeVisible()
    await expect(thumbnails(page.getByRole('main'))).toBeVisible()
  })
})
