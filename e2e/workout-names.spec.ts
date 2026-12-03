// E2E for specs/features/20261203-1101-descriptive-workout-names.md.
// Written from the spec's acceptance criteria and UI contract. Each test starts
// from a fresh browser context and runs onboarding through the app.

import { expect, test, type Page } from '@playwright/test'

const ROTATION = 'You alternate the two workouts: A, B, A one week, then B, A, B the next.'
const WORKOUT_A = 'Workout A: Push, legs and hips'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const spin = (page: Page, name: string) => page.getByRole('spinbutton', { name })

/** Runs the placement test through the app and lands on the result screen. */
async function onboard(page: Page, pushUps: number, squats: number, plankSec: number) {
  await page.clock.install()
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await spin(page, 'Push-ups done').fill(String(pushUps))
  await button(page, 'Next').click()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await spin(page, 'Squats done').fill(String(squats))
  await button(page, 'Next').click()
  await button(page, 'Start').click()
  await page.clock.runFor(plankSec * 1000)
  await button(page, 'Stop').click()
  await spin(page, 'Seconds held').fill(String(plankSec))
  await button(page, 'See my program').click()
  await expect(page.getByRole('heading', { name: 'Your program', exact: true })).toBeVisible()
}

const region = (page: Page, name: string) => page.getByRole('region', { name })

test('AC3, AC5, AC9: beginner result shows the new workout names and the alternation line', async ({ page }) => {
  await onboard(page, 3, 25, 40)
  await expect(page.getByText('Beginner Full Body')).toBeVisible()
  await expect(region(page, WORKOUT_A)).toBeVisible()
  await expect(region(page, 'Workout B: Push, legs and core')).toBeVisible()
  await expect(page.getByText(ROTATION)).toBeVisible()
  await expect(page.getByText(/Full Body [AB]/)).toHaveCount(0)

  // AC5: the line sits between the results and the workout lists.
  const resultsBox = await page.getByText('Plank: 40 s').boundingBox()
  const lineBox = await page.getByText(ROTATION).boundingBox()
  const dayABox = await region(page, WORKOUT_A).boundingBox()
  expect(resultsBox && lineBox && dayABox).toBeTruthy()
  expect(lineBox!.y).toBeGreaterThan(resultsBox!.y)
  expect(dayABox!.y).toBeGreaterThan(lineBox!.y)
})

test('AC4: intermediate result names Workout B "Shoulders, legs and core"', async ({ page }) => {
  await onboard(page, 10, 30, 60)
  await expect(page.getByText('Intermediate Full Body')).toBeVisible()
  await expect(region(page, WORKOUT_A)).toBeVisible()
  await expect(region(page, 'Workout B: Shoulders, legs and core')).toBeVisible()
})

test('AC4: advanced result uses the same names as intermediate', async ({ page }) => {
  await onboard(page, 25, 45, 90)
  await expect(page.getByText('Advanced Full Body')).toBeVisible()
  await expect(region(page, WORKOUT_A)).toBeVisible()
  await expect(region(page, 'Workout B: Shoulders, legs and core')).toBeVisible()
})

test('AC6, AC9: home shows the next workout with its letter and name', async ({ page }) => {
  await onboard(page, 10, 30, 60)
  await button(page, 'Go to home').click()
  await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
  await expect(page.getByText(/Full Body [AB]/)).toHaveCount(0)
})

test('AC7: the saved program keeps showing the new names after a reload', async ({ page }) => {
  await onboard(page, 3, 25, 40)
  await page.reload()
  await expect(region(page, 'Workout B: Push, legs and core')).toBeVisible()
  await page.goto('/')
  await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
})

test('AC8: the new names show offline after the app has loaded once', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await context.setOffline(true)
  await onboard(page, 10, 30, 60)
  await expect(region(page, 'Workout B: Shoulders, legs and core')).toBeVisible()
  await button(page, 'Go to home').click()
  await expect(page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
})
