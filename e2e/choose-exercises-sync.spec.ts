// E2E for specs/features/20261214-2113-choose-individual-exercises.md, AC25
// (sync). Written from the spec's acceptance criteria and UI contract: two
// browser contexts signed in to the same fresh test account against the local
// Supabase, as in the existing sync E2E. Needs the local Supabase
// (`npm run db:start`) with this feature's migration and a build with
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY pointing at it. Dates and timers
// run on Playwright's clock, in UTC.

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
const h1 = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const inGroup = (page: Page, type: string, name: string) =>
  page.getByRole('group', { name: type, exact: true }).getByRole('checkbox', { name, exact: true })
const target = (page: Page) => page.getByRole('status', { name: 'Target' })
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

/**
 * Onboarding with Push picked as Knee Push-up (tested at 20) and Squat
 * Automatic (squats 30): Intermediate, Knee Push-up starts at 13.
 */
async function onboardKnee(page: Page) {
  await page.goto('/')
  await link(page, 'Choose exercise types').click()
  await inGroup(page, 'Push', 'Knee Push-up').click()
  await inGroup(page, 'Squat', 'Automatic').click()
  await button(page, 'Next').click()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await page.getByRole('spinbutton', { name: 'Squats done' }).fill('30')
  await button(page, 'Next').click()
  await page.getByRole('spinbutton', { name: 'Reps done' }).fill('20')
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

/** Opens the next workout and returns its first exercise and target, then leaves it unstarted. */
async function firstSlot(page: Page) {
  await page.goto('/')
  await button(page, 'Start workout').or(button(page, 'Resume workout')).click()
  await expect(target(page)).toBeVisible()
  return { name: await h1(page, /.+/).first().textContent(), target: await target(page).textContent() }
}

test('AC25: picks and the exercise test sync to another device, and the later change wins', async ({ browser }) => {
  const email = freshEmail('picks')
  const a = await device(browser)
  await onboardKnee(a.page)
  await signIn(a.page, email)
  await waitSynced(a.page)

  // B shows the same groups, workout and initial target after a sync.
  const b = await device(browser, '2026-12-01T10:00:00Z')
  await signIn(b.page, email)
  await expect(b.page.getByText('Intermediate Full Body')).toBeVisible()
  await waitSynced(b.page)
  await b.page.goto('/exercises')
  await expect(inGroup(b.page, 'Push', 'Knee Push-up')).toBeChecked()
  await expect(inGroup(b.page, 'Push', 'Automatic')).not.toBeChecked()
  await expect(inGroup(b.page, 'Squat', 'Automatic')).toBeChecked()
  await b.page.goto('/')
  await expect(button(b.page, 'Start workout')).toBeVisible()
  expect((await nextExercises(b.page))[0]).toContain('Knee Push-up')
  expect(await firstSlot(b.page)).toEqual({ name: 'Knee Push-up', target: '13 reps' })

  // A later change on B (Push back to Automatic) wins on A, with no test.
  await b.page.goto('/exercises')
  await b.page.clock.setSystemTime(new Date('2026-12-01T12:00:00Z'))
  await inGroup(b.page, 'Push', 'Automatic').click()
  // Push has no level yet (it was picked at onboarding): its push-ups test runs first (AC7, AC21).
  await button(b.page, 'Next').click()
  await b.page.getByRole('spinbutton', { name: 'Push-ups done' }).fill('14')
  await button(b.page, 'Save').click()
  await expect(b.page).toHaveURL(/\/$/)
  await waitSynced(b.page)

  await a.page.clock.setSystemTime(new Date('2026-12-01T13:00:00Z'))
  await a.page.reload()
  await waitSynced(a.page)
  await a.page.goto('/exercises')
  await expect(inGroup(a.page, 'Push', 'Automatic')).toBeChecked()
  await expect(inGroup(a.page, 'Push', 'Knee Push-up')).not.toBeChecked()

  // Picking Knee Push-up again on A needs no test: its result synced.
  await a.page.clock.setSystemTime(new Date('2026-12-01T14:00:00Z'))
  await inGroup(a.page, 'Push', 'Knee Push-up').click()
  await expect(button(a.page, 'Next')).toHaveCount(0)
  await button(a.page, 'Save').click()
  await expect(a.page).toHaveURL(/\/$/)

  await Promise.all([a.context.close(), b.context.close()])
})

test("AC25: another account's picks and test results never appear", async ({ browser }) => {
  const a = await device(browser)
  await onboardKnee(a.page)
  await signIn(a.page, freshEmail('picks-a'))
  await waitSynced(a.page)

  const b = await device(browser)
  await signIn(b.page, freshEmail('picks-b'))
  await expect(button(b.page, 'Start placement test')).toBeVisible()
  await link(b.page, 'Choose exercise types').click()
  await expect(b.page.getByRole('checkbox', { checked: true })).toHaveCount(0)
  // Knee Push-up was never tested on this account: it needs its test.
  await inGroup(b.page, 'Push', 'Knee Push-up').click()
  await button(b.page, 'Next').click()
  await expect(h1(b.page, 'Knee Push-up')).toBeVisible()
  await expect(b.page.getByRole('spinbutton', { name: 'Reps done' })).toHaveValue('0')
  await Promise.all([a.context.close(), b.context.close()])
})
