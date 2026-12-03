// E2E for the number field fix: tapping selects the number, backspace can
// empty the field, and an empty field counts as 0 (shown again on blur).
// Runs on the mobile Chrome (Pixel 7, touch) project.

import { expect, test, type Page } from '@playwright/test'

const field = (page: Page) => page.getByRole('spinbutton', { name: 'Push-ups done' })

async function openPushUps(page: Page) {
  await page.goto('/onboarding/push-ups')
  await expect(field(page)).toHaveValue('0')
}

test('tapping the field selects the number, so typing replaces it', async ({ page }) => {
  await openPushUps(page)
  // Start from a non-zero value: "0" then "12" would also read as 12.
  await field(page).fill('12')
  await expect(field(page)).toHaveValue('12')

  // Tap the field: 12 is selected, so 7 replaces it rather than making 127.
  await page.getByRole('heading', { name: 'Push-ups' }).tap()
  await field(page).tap()
  await page.keyboard.type('7')
  await expect(field(page)).toHaveValue('7')
})

test('backspace empties the field, and leaving it shows 0 again', async ({ page }) => {
  await openPushUps(page)
  await field(page).tap()
  await page.keyboard.press('Backspace')
  await expect(field(page)).toHaveValue('')

  await page.getByRole('heading', { name: 'Push-ups' }).tap()
  await expect(field(page)).toHaveValue('0')
})

test('an empty field counts as 0 when moving on', async ({ page }) => {
  await openPushUps(page)
  await field(page).fill('9')
  await field(page).tap()
  await page.keyboard.press('Backspace')
  await expect(field(page)).toHaveValue('')
  await page.getByRole('button', { name: 'Next', exact: true }).tap()
  await expect(page.getByRole('heading', { name: 'Squats in 60 seconds' })).toBeVisible()

  await page.getByRole('link', { name: 'Back' }).tap()
  await expect(field(page)).toHaveValue('0')
})
