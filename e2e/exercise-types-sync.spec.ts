// E2E for specs/features/20261207-1422-choose-exercise-types.md, AC29 (sync).
// Written from the spec's acceptance criteria and UI contract: two browser
// contexts signed in to the same fresh test account against the local
// Supabase, as in the auth E2E setup. Needs the local Supabase
// (`npm run db:start`) and a build with VITE_SUPABASE_URL /
// VITE_SUPABASE_ANON_KEY pointing at it. Sign-in opens the email link from the
// local mail catcher (email link spec: the email holds no code). Dates and timers run on Playwright's clock, in UTC.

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
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
const TYPE_GROUPS = ['Push', 'Shoulders', 'Squat', 'Hips', 'Calves', 'Pull', 'Plank', 'Front core', 'Side plank', 'Finishers']
/** A type now has no checkbox of its own: its "Automatic" box in the type's group stands for it. */
const checkbox = (page: Page, name: string) =>
  TYPE_GROUPS.includes(name)
    ? page.getByRole('group', { name, exact: true }).getByRole('checkbox', { name: 'Automatic', exact: true })
    : page.getByRole('checkbox', { name, exact: true })
const nextExercises = (page: Page) =>
  page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem').allTextContents()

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

async function signIn(page: Page, email: string) {
  const before = await mailCount(email)
  await page.goto('/account')
  await expect(h1(page, 'Account')).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill(email)
  await spaceSend(page, email)
  await button(page, 'Email me a sign-in link').click()
  await expect(page.getByText(`We sent a sign-in link to ${email}.`, { exact: true })).toBeVisible()
  // Opened in the browser that asked, so it signs in without the confirmation dialog.
  await page.goto(await waitForLink(email, before + 1))
  await expect(page).not.toHaveURL(/\/account/, { timeout: 15_000 })
}

async function waitSynced(page: Page) {
  await page.goto('/account')
  await expect(page.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })
}

/** Default placement test: push 14, squats 30, plank 45 → Intermediate. */
async function onboard(page: Page) {
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await page.getByRole('spinbutton', { name: 'Push-ups done' }).fill('14')
  await button(page, 'Next').click()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await page.getByRole('spinbutton', { name: 'Squats done' }).fill('30')
  await button(page, 'Next').click()
  await button(page, 'Start').click()
  await page.clock.runFor(45_000)
  await button(page, 'Stop').click()
  await page.getByRole('spinbutton', { name: 'Seconds held' }).fill('45')
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

async function homeHasPushUp(page: Page) {
  await page.goto('/')
  await expect(button(page, 'Start workout')).toBeVisible()
  return (await nextExercises(page)).some((t) => t.includes('Push-up'))
}

test('AC29: a selection change syncs to another device, and the later of two changes wins', async ({ browser }) => {
  const email = freshEmail('types')
  const a = await device(browser)
  await onboard(a.page)
  await signIn(a.page, email)
  await waitSynced(a.page)
  const b = await device(browser, '2026-12-01T10:00:00Z')
  await signIn(b.page, email)
  await expect(b.page.getByText('Intermediate Full Body')).toBeVisible()

  // A unchecks Push; B shows the same selection and adapted workout after a sync.
  await a.page.clock.setSystemTime(new Date('2026-12-01T11:00:00Z'))
  await a.page.goto('/exercises')
  await checkbox(a.page, 'Push').click()
  await button(a.page, 'Save').click()
  await expect(a.page).toHaveURL(/\/$/)
  await waitSynced(a.page)

  await b.page.clock.setSystemTime(new Date('2026-12-01T12:00:00Z'))
  await b.page.reload()
  await waitSynced(b.page)
  expect(await homeHasPushUp(b.page)).toBe(false)
  await b.page.goto('/exercises')
  await expect(checkbox(b.page, 'Push')).not.toBeChecked()

  // B checks Push again later; A follows after its next sync.
  await checkbox(b.page, 'Push').click()
  await button(b.page, 'Save').click()
  await expect(b.page).toHaveURL(/\/$/)
  await waitSynced(b.page)

  await a.page.clock.setSystemTime(new Date('2026-12-01T13:00:00Z'))
  await a.page.reload()
  await waitSynced(a.page)
  expect(await homeHasPushUp(a.page)).toBe(true)
  await a.page.goto('/exercises')
  await expect(checkbox(a.page, 'Push')).toBeChecked()

  await Promise.all([a.context.close(), b.context.close()])
})

test("AC29: another account's selection never appears", async ({ browser }) => {
  const a = await device(browser)
  await onboard(a.page)
  await signIn(a.page, freshEmail('types-a'))
  await a.page.goto('/exercises')
  await checkbox(a.page, 'Push').click()
  await button(a.page, 'Save').click()
  await waitSynced(a.page)

  const b = await device(browser)
  await signIn(b.page, freshEmail('types-b'))
  // A new account has no program: onboarding, with nothing checked
  // (choose-individual-exercises AC2), so none of A's nine Automatic types shows.
  await expect(button(b.page, 'Start placement test')).toBeVisible()
  await link(b.page, 'Choose exercise types').click()
  await expect(h1(b.page, 'Choose your exercises')).toBeVisible()
  await expect(checkbox(b.page, 'Squat')).not.toBeChecked()
  await expect(b.page.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await Promise.all([a.context.close(), b.context.close()])
})
