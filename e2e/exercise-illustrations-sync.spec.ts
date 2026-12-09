// E2E for specs/features/20261209-0730-exercise-illustrations.md, AC19 (signed-in user).
// Written from the spec's acceptance criteria and UI contract: two browser
// contexts signed in to the same fresh test account against the local
// Supabase, as in the auth E2E setup. Needs the local Supabase
// (`npm run db:start`) and a build with VITE_SUPABASE_URL /
// VITE_SUPABASE_ANON_KEY pointing at it. Sign-in opens the email link from the
// local mail catcher. Dates and timers run on Playwright's clock, in UTC.

import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })
test.describe.configure({ timeout: 120_000 })

const BASE_URL = 'http://localhost:4173'
const MAIL = 'http://127.0.0.1:54324'
const SYNCED = 'All changes are synced.'

async function device(browser: Browser, startIso = '2026-12-01T09:00:00Z'): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ ...devices['Pixel 7'], timezoneId: 'UTC', baseURL: BASE_URL })
  const page = await context.newPage()
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true })
  })
  await page.clock.install({ time: new Date(startIso) })
  return { context, page }
}

const freshEmail = (tag: string) => `${tag}-${crypto.randomUUID().slice(0, 8)}@example.test`
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })

/** The local auth server accepts one email per address per second; space the sends. */
const lastSend = new Map<string, number>()
async function spaceSend(page: Page, email: string) {
  const wait = (lastSend.get(email) ?? 0) + 2500 - Date.now()
  if (wait > 0) await page.waitForTimeout(wait)
  lastSend.set(email, Date.now())
}

async function mailCount(email: string): Promise<number> {
  const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
  const body = (await res.json()) as { messages?: unknown[] }
  return body.messages?.length ?? 0
}

async function waitForLink(email: string, count: number): Promise<string> {
  let link = ''
  await expect(async () => {
    const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
    const body = (await res.json()) as { messages: { ID: string }[] }
    expect(body.messages.length).toBeGreaterThanOrEqual(count)
    const msg = (await (await fetch(`${MAIL}/api/v1/message/${body.messages[0]!.ID}`)).json()) as { HTML: string }
    const href = /href="([^"]+)"/.exec(msg.HTML)?.[1]
    expect(href).toBeTruthy()
    link = href!.replaceAll('&amp;', '&')
  }).toPass({ timeout: 15_000 })
  return link
}

/** Signs in with the email link, opened in the browser that asked (no confirmation dialog). */
async function signIn(page: Page, email: string) {
  const before = await mailCount(email)
  await page.goto('/account')
  await expect(h1(page, 'Account')).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await spaceSend(page, email)
  await button(page, 'Email me a sign-in link').click()
  await expect(page.getByText(`We sent a sign-in link to ${email}.`, { exact: true })).toBeVisible()
  await page.goto(await waitForLink(email, before + 1))
  await expect(page).not.toHaveURL(/\/account/, { timeout: 15_000 })
}

async function waitSynced(page: Page) {
  await page.goto('/account')
  await expect(page.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })
}

/** Assumed test data: push-ups 3, squats 10, plank 15 → beginner program. */
async function onboard(page: Page) {
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await page.getByRole('spinbutton', { name: 'Push-ups done' }).fill('3')
  await button(page, 'Next').click()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await page.getByRole('spinbutton', { name: 'Squats done' }).fill('10')
  await button(page, 'Next').click()
  await button(page, 'Start').click()
  await page.clock.runFor(15_000)
  await button(page, 'Stop').click()
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

/** Home's next-workout thumbnails, as the exercise each one shows. */
async function homeThumbnails(page: Page): Promise<(string | null)[]> {
  await page.goto('/')
  const thumbs = page.getByRole('list', { name: 'Next workout exercises' }).getByTestId('exercise-thumbnail')
  await expect(thumbs.first()).toBeVisible()
  const values: (string | null)[] = []
  for (const thumb of await thumbs.all()) {
    await expect(thumb).toBeVisible()
    values.push(await thumb.getAttribute('data-exercise'))
  }
  return values
}

test('AC19: a signed-in user sees the same illustrations, on this device and another, unchanged by sign-in and sync', async ({
  browser,
}) => {
  const email = freshEmail('illustrations')
  const phone = await device(browser)
  await onboard(phone.page)
  const asGuest = await homeThumbnails(phone.page)

  await signIn(phone.page, email)
  await waitSynced(phone.page)
  expect(await homeThumbnails(phone.page)).toEqual(asGuest)
  await button(phone.page, 'Start workout').click()
  await expect(phone.page.getByRole('img', { name: 'How to do Bodyweight Squat', exact: true })).toBeVisible()

  // Another device signed in to the same account shows the same thumbnails and demo.
  const tablet = await device(browser)
  await signIn(tablet.page, email)
  expect(await homeThumbnails(tablet.page)).toEqual(asGuest)
  await tablet.page.goto('/workout')
  await expect(tablet.page.getByRole('img', { name: 'How to do Bodyweight Squat', exact: true })).toBeVisible()

  await phone.context.close()
  await tablet.context.close()
})
