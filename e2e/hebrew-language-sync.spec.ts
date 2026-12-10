// E2E for specs/features/20261210-0720-hebrew-language-support.md (signed-in
// criteria: AC16, AC20, AC22-AC26). Written from the spec's acceptance criteria
// and UI contract: browser contexts signed in to fresh test accounts against the
// local Supabase, as in the auth E2E setup. Needs the local Supabase
// (`npm run db:start`) and a build with VITE_SUPABASE_URL /
// VITE_SUPABASE_ANON_KEY pointing at it. Sign-in opens the email link from the
// local mail catcher. Dates run on Playwright's clock, in UTC. Hebrew strings
// outside the contract's table come from the plan's string table.

import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })
test.describe.configure({ timeout: 150_000 })

const BASE_URL = 'http://localhost:4173'
const MAIL = 'http://127.0.0.1:54324'

type Lang = 'en' | 'he'
const T = {
  en: {
    account: 'Account',
    email: 'Email',
    send: 'Email me a sign-in link',
    sent: (email: string) => `We sent a sign-in link to ${email}.`,
    synced: 'All changes are synced.',
    toOther: 'עברית',
  },
  he: {
    account: 'חשבון',
    email: 'אימייל',
    send: 'שלח לי קישור התחברות',
    sent: (email: string) => `שלחנו קישור התחברות אל ${email}.`,
    synced: 'כל השינויים מסונכרנים.',
    toOther: 'English',
  },
} as const

async function device(
  browser: Browser,
  startIso = '2026-12-01T09:00:00Z',
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ ...devices['Pixel 7'], timezoneId: 'UTC', locale: 'en-US', baseURL: BASE_URL })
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
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

async function expectLanguage(page: Page, lang: Lang, timeout = 10_000) {
  await expect(page.locator('html')).toHaveAttribute('lang', lang, { timeout })
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'he' ? 'rtl' : 'ltr', { timeout })
}

/**
 * Makes an explicit choice of `lang` from Home (or the intro, on a device with
 * no program). Already showing `lang`, it taps twice, so the choice is stored
 * at the current clock time.
 */
async function switchTo(page: Page, lang: Lang, { navigate = true } = {}) {
  if (navigate) await page.goto('/')
  const other: Lang = lang === 'he' ? 'en' : 'he'
  await expect(page.getByRole('button', { name: /^(עברית|English)$/ })).toBeVisible()
  if ((await page.locator('html').getAttribute('lang')) === lang) {
    await button(page, T[lang].toOther).click()
    await expectLanguage(page, other)
  }
  await button(page, T[other].toOther).click()
  await expectLanguage(page, lang)
  // The choice is saved just after the screen switches; give it the moment a
  // person would take before the test navigates away.
  await page.waitForTimeout(500)
}

/** The local auth server accepts one email per address per second; space the sends. */
const lastSend = new Map<string, number>()
async function spaceSend(page: Page, email: string) {
  const wait = (lastSend.get(email) ?? 0) + 2500 - Date.now()
  if (wait > 0) await page.waitForTimeout(wait)
  lastSend.set(email, Date.now())
}

interface Mail {
  link: string
  text: string
  subject: string
}

async function mailCount(email: string): Promise<number> {
  const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
  const body = (await res.json()) as { messages?: unknown[] }
  return body.messages?.length ?? 0
}

async function waitForMail(email: string, count: number): Promise<Mail> {
  let found: Mail | null = null
  await expect(async () => {
    const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
    const body = (await res.json()) as { messages: { ID: string }[] }
    expect(body.messages.length).toBeGreaterThanOrEqual(count)
    const msg = (await (await fetch(`${MAIL}/api/v1/message/${body.messages[0]!.ID}`)).json()) as {
      HTML: string
      Text: string
      Subject: string
    }
    const href = /href="([^"]+)"/.exec(msg.HTML)?.[1]
    expect(href).toBeTruthy()
    found = { link: href!.replaceAll('&amp;', '&'), text: msg.Text, subject: msg.Subject }
  }).toPass({ timeout: 15_000 })
  return found!
}

/** Signs in from the Account screen in `lang`; returns the email that was sent. */
async function signIn(page: Page, email: string, lang: Lang = 'en'): Promise<Mail> {
  const before = await mailCount(email)
  await page.goto('/account')
  await expect(h1(page, T[lang].account)).toBeVisible()
  await page.getByLabel(T[lang].email, { exact: true }).fill(email)
  await spaceSend(page, email)
  await button(page, T[lang].send).click()
  await expect(page.getByText(T[lang].sent(email), { exact: true })).toBeVisible()
  const mail = await waitForMail(email, before + 1)
  await page.goto(mail.link)
  await expect(page).not.toHaveURL(/\/account/, { timeout: 15_000 })
  return mail
}

async function waitSynced(page: Page, lang: Lang) {
  await page.goto('/account')
  await expect(page.getByText(T[lang].synced, { exact: true })).toBeVisible({ timeout: 20_000 })
}

/** Placement in English: push-ups 10, squats 30, plank 45 → Intermediate. */
async function onboard(page: Page) {
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await page.getByRole('spinbutton', { name: 'Push-ups done' }).fill('10')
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

/** Two devices signed in to one new account, both in English, A onboarded. */
async function twoDevices(browser: Browser, tag: string) {
  const email = freshEmail(tag)
  const a = await device(browser)
  await onboard(a.page)
  await signIn(a.page, email)
  await waitSynced(a.page, 'en')
  const b = await device(browser, '2026-12-01T09:30:00Z')
  await signIn(b.page, email)
  await expect(button(b.page, 'Start workout')).toBeVisible()
  await expectLanguage(b.page, 'en')
  return { email, a, b }
}

// ---------------------------------------------------------------------------

test('AC22: a choice syncs to the other device, which picks it up on start and on reconnect', async ({ browser }) => {
  const { a, b } = await twoDevices(browser, 'lang-sync')

  await a.page.clock.setSystemTime(new Date('2026-12-01T10:00:00Z'))
  await switchTo(a.page, 'he')
  await waitSynced(a.page, 'he')

  // On start: B reopens the app.
  await b.page.clock.setSystemTime(new Date('2026-12-01T10:01:00Z'))
  await b.page.goto('/')
  await expectLanguage(b.page, 'he', 20_000)
  await expect(button(b.page, 'התחל אימון')).toBeVisible()

  // On reconnect: B's open screen switches with no reload.
  await a.page.clock.setSystemTime(new Date('2026-12-01T10:10:00Z'))
  await switchTo(a.page, 'en')
  await waitSynced(a.page, 'en')
  await b.context.setOffline(true)
  await b.context.setOffline(false)
  await expectLanguage(b.page, 'en', 20_000)
  await expect(button(b.page, 'Start workout')).toBeVisible()

  await Promise.all([a.context.close(), b.context.close()])
})

test('AC22: the later change wins: A picks Hebrew at 10:00, B picks English at 10:05, both end in English', async ({ browser }) => {
  const { a, b } = await twoDevices(browser, 'lang-conflict')
  await a.page.goto('/')
  await b.page.goto('/')
  await a.page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await b.page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await a.context.setOffline(true)
  await b.context.setOffline(true)

  await a.page.clock.setSystemTime(new Date('2026-12-01T10:00:00Z'))
  await switchTo(a.page, 'he', { navigate: false })
  await b.page.clock.setSystemTime(new Date('2026-12-01T10:05:00Z'))
  await switchTo(b.page, 'en', { navigate: false })

  // Back online: A sends first, then B; then A picks up B's later change.
  await a.context.setOffline(false)
  await waitSynced(a.page, 'he')
  await b.context.setOffline(false)
  await waitSynced(b.page, 'en')
  await a.page.clock.setSystemTime(new Date('2026-12-01T10:10:00Z'))
  await a.page.goto('/')
  await expectLanguage(a.page, 'en', 20_000)
  await expectLanguage(b.page, 'en')

  await Promise.all([a.context.close(), b.context.close()])
})

test('AC16, AC20, AC23: first sign-in from a Hebrew screen uploads the device choice; it beats an older choice on another device', async ({ browser }) => {
  const email = freshEmail('lang-first')
  const a = await device(browser, '2026-12-01T10:00:00Z')
  await switchTo(a.page, 'he')

  // AC16, AC20: the Hebrew sentence shows the address whole; the email itself stays English.
  const mail = await signIn(a.page, email, 'he')
  expect(`${mail.subject}\n${mail.text}`).not.toMatch(/[֐-׿]/)
  expect(mail.subject).toMatch(/[A-Za-z]/)
  await expectLanguage(a.page, 'he')
  await waitSynced(a.page, 'he')

  // Only the account has a value: a device that never chose takes it.
  const b = await device(browser, '2026-12-01T11:00:00Z')
  await signIn(b.page, email)
  await expectLanguage(b.page, 'he', 20_000)

  // Both have a value: an English choice made at 09:00 loses to the account's 10:00 Hebrew.
  const c = await device(browser, '2026-12-01T09:00:00Z')
  await switchTo(c.page, 'en')
  await c.page.clock.setSystemTime(new Date('2026-12-01T11:30:00Z'))
  await signIn(c.page, email)
  await expectLanguage(c.page, 'he', 20_000)

  await Promise.all([a.context.close(), b.context.close(), c.context.close()])
})

test('AC23: first sign-in with no choice anywhere stores nothing; each device follows its browser', async ({ browser }) => {
  const email = freshEmail('lang-none')
  const a = await device(browser)
  await onboard(a.page)
  await signIn(a.page, email)
  await waitSynced(a.page, 'en')
  await expectLanguage(a.page, 'en')

  const context = await browser.newContext({ ...devices['Pixel 7'], timezoneId: 'UTC', locale: 'he-IL', baseURL: BASE_URL })
  const hebrewPage = await context.newPage()
  await hebrewPage.clock.install({ time: new Date('2026-12-01T10:00:00Z') })
  await signIn(hebrewPage, email, 'he')
  await expectLanguage(hebrewPage, 'he')
  await hebrewPage.reload()
  await expectLanguage(hebrewPage, 'he')
  // And A stays in English after its next sync.
  await waitSynced(a.page, 'en')
  await a.page.goto('/')
  await expectLanguage(a.page, 'en')

  await Promise.all([a.context.close(), context.close()])
})

test('AC24: a change from another device waits until the workout in progress ends', async ({ browser }) => {
  const { a, b } = await twoDevices(browser, 'lang-workout')
  await b.page.goto('/')
  await button(b.page, 'Start workout').click()
  await expect(button(b.page, 'Log set')).toBeVisible()

  await a.page.clock.setSystemTime(new Date('2026-12-01T10:00:00Z'))
  await switchTo(a.page, 'he')
  await waitSynced(a.page, 'he')

  // B syncs mid-workout (reconnect, then a reload of the player): still English.
  await b.context.setOffline(true)
  await b.context.setOffline(false)
  await b.page.waitForTimeout(3_000)
  await expectLanguage(b.page, 'en')
  await b.page.reload()
  await expect(button(b.page, 'Log set')).toBeVisible()
  await b.page.waitForTimeout(1_000)
  await expectLanguage(b.page, 'en')
  await button(b.page, 'Log set').click()
  await expect(h1(b.page, 'Rest')).toBeVisible()
  await expectLanguage(b.page, 'en')

  // Ending the workout applies it.
  await button(b.page, 'Skip rest').click()
  await button(b.page, 'End workout').click()
  await dialog(b.page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
  await expectLanguage(b.page, 'he', 20_000)

  await Promise.all([a.context.close(), b.context.close()])
})

test("AC25, AC26: sign-out keeps the device's language; the next user without a choice keeps it and never gets A's", async ({ browser }) => {
  const emailA = freshEmail('lang-a')
  const emailB = freshEmail('lang-b')
  const d = await device(browser)
  await onboard(d.page)
  await signIn(d.page, emailA)
  await switchTo(d.page, 'he')
  await waitSynced(d.page, 'he')

  // AC25: sign out from the Hebrew Account screen; the intro opens in Hebrew.
  await button(d.page, 'התנתק').click()
  await dialog(d.page, 'להתנתק?').getByRole('button', { name: 'התנתק', exact: true }).click()
  await expect(d.page).toHaveURL(/\/onboarding$/)
  await expectLanguage(d.page, 'he')
  await expect(button(d.page, 'התחל מבחן התאמה')).toBeVisible()
  await d.page.reload()
  await expectLanguage(d.page, 'he')

  // AC26: B, with no language of their own, signs in on the same device: still Hebrew.
  await signIn(d.page, emailB, 'he')
  await expectLanguage(d.page, 'he')
  await waitSynced(d.page, 'he')

  // B's account didn't receive A's choice: B on a fresh English device stays English.
  const other = await device(browser, '2026-12-01T12:00:00Z')
  await signIn(other.page, emailB)
  await other.page.waitForTimeout(2_000)
  await expectLanguage(other.page, 'en')

  await Promise.all([d.context.close(), other.context.close()])
})
