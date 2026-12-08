// E2E for specs/features/20261206-1433-auth-and-sync.md and, for email
// sign-in, specs/features/20261208-0829-email-link-only-sign-in.md, which
// replaces auth spec AC5-AC8 (the email holds only a link; no code).
// Written from the specs' acceptance criteria and UI contracts. Each test starts
// from fresh browser contexts (empty IndexedDB, no session) and fresh email
// addresses, and sets up its own data through the app. Sign-in uses the email
// link, read from the local Supabase mail catcher. Dates and timers run
// on Playwright's clock, in UTC. Needs the local Supabase (`npm run db:start`)
// and a build with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY pointing at it.
// Failures (send, sync, download, delete) are forced by failing the request to
// the local Supabase, as the spec's assumed test data says.

import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC' })
// Multi-device flows play whole workouts on two devices.
test.describe.configure({ timeout: 120_000 })

const BASE_URL = 'http://localhost:4173'
const MAIL = 'http://127.0.0.1:54324'
const AUTH_SERVER = /127\.0\.0\.1:54321|localhost:54321/

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Stubs vibration and wake lock (as the other E2E files do). */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => ({
          released: false,
          release: async () => undefined,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }),
      },
    })
  })
}

/** A separate device: a fresh browser context (empty IndexedDB, no session) with its own clock. */
async function device(browser: Browser, startIso = '2026-12-01T09:00:00Z'): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ ...devices['Pixel 7'], timezoneId: 'UTC', baseURL: BASE_URL })
  const page = await context.newPage()
  await instrument(page)
  await page.clock.install({ time: new Date(startIso) })
  return { context, page }
}

const freshEmail = (tag: string) => `${tag}-${crypto.randomUUID().slice(0, 8)}@example.test`

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const h1 = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const h2 = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true })
const spin = (page: Page, name: string | RegExp) => page.getByRole('spinbutton', { name })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })
const alertBox = (page: Page) => page.getByRole('alert')
const target = (page: Page) => page.getByRole('status', { name: 'Target' })
const exerciseList = (page: Page) =>
  page.getByRole('list', { name: 'Next workout exercises' }).getByRole('listitem')

const P1 = { pushUps: 3, squats: 15, plank: 25 }
const P2 = { pushUps: 10, squats: 35, plank: 60 }
type Placement = typeof P1
const WORKOUT_A = 'Workout A: Push, legs and hips'
const WORKOUT_B = 'Workout B: Push, legs and core'

const INTRO_LINK = 'Already have an account? Sign in'
const GUEST_TEXT =
  'Sign in to back up your workouts and use them on your other devices. PlainFit works without an account.'
const SYNCED = 'All changes are synced.'
const SYNC_OFFLINE = "You're offline. Changes are saved on this device and sync when you're back online."
const SYNC_FAILED = "Couldn't sync. Changes are saved on this device."
const OFFLINE_SIGN_IN = "You're offline. Connect to the internet to sign in."
const BLOCKED = 'Finish or end your workout first. Then you can sign in.'
const DOWNLOAD_FAILED = "Couldn't get your workouts from your account. Try again."

/** Runs the placement test from the onboarding intro and goes home. */
async function placement(page: Page, p: Placement) {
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

async function onboard(page: Page, p: Placement = P1) {
  await page.goto('/')
  await placement(page, p)
}

/** Moves the device clock to `iso` and reopens the app at home. */
async function goHomeAt(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

async function skipRest(page: Page) {
  await expect(h1(page, 'Rest')).toBeVisible()
  await button(page, 'Skip rest').click()
}

/** Logs a reps exercise (results, or the prefilled target for null), rated Good. */
async function repsSlot(page: Page, sets: (number | null)[], then: 'Next exercise' | 'Finish workout' = 'Next exercise') {
  for (const [i, result] of sets.entries()) {
    if (result !== null) await spin(page, /^Reps done/).fill(String(result))
    await button(page, 'Log set').click()
    if (i < sets.length - 1) await skipRest(page)
  }
  await expect(h1(page, /^How did .* feel\?$/)).toBeVisible()
  await button(page, then).click()
  if (then === 'Next exercise') await skipRest(page)
}

async function timedSlot(page: Page, sets: number, seconds: number, opts: { perSide?: boolean; then?: 'Next exercise' | 'Finish workout' } = {}) {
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

async function startWorkout(page: Page) {
  await button(page, 'Start workout').click()
  await expect(target(page)).toBeVisible()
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

/** P1 Workout A as prescribed. */
async function playWorkoutA(page: Page) {
  await startWorkout(page)
  await repsSlot(page, [null, null]) // Bodyweight Squat
  await repsSlot(page, [null, null]) // Knee Push-up
  await repsSlot(page, [null, null]) // Glute Bridge
  await repsSlot(page, [null, null]) // Superman
  await timedSlot(page, 2, 20, { then: 'Finish workout' }) // Plank
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

/** P1 Workout B as prescribed, the first time. */
async function playWorkoutB(page: Page) {
  await startWorkout(page)
  await repsSlot(page, [null, null]) // Bodyweight Squat
  await repsSlot(page, [null, null]) // Knee Push-up
  await repsSlot(page, [null, null]) // Calf Raise
  await repsSlot(page, [null, null]) // Superman
  await timedSlot(page, 2, 20) // Dead Bug
  await timedSlot(page, 2, 15, { perSide: true, then: 'Finish workout' }) // Knee Side Plank
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

/** Makes the service worker control the page, so the app opens offline. */
async function cacheApp(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
}

/** A faked response from the local Supabase, with the CORS headers the real one sends. */
const fake = (status: number, json: unknown, headers: Record<string, string> = {}) => ({
  status,
  json,
  headers: {
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'x-sb-error-code',
    ...headers,
  },
})

// --- mail catcher ---------------------------------------------------------

/**
 * The local auth server accepts one email per address per second. Two test
 * devices can ask faster than a person, so sends to one address are spaced.
 */
const lastSend = new Map<string, number>()
async function spaceSend(page: Page, email: string) {
  const wait = (lastSend.get(email) ?? 0) + 2500 - Date.now()
  if (wait > 0) await page.waitForTimeout(wait)
  lastSend.set(email, Date.now())
}

interface Mail {
  link: string
  text: string
  html: string
  subject: string
}

async function mailCount(email: string): Promise<number> {
  const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
  const body = (await res.json()) as { messages_count?: number; messages?: unknown[] }
  return body.messages?.length ?? 0
}

/** Waits for email number `count` (1-based) to `email` and returns its link and content. */
async function waitForMail(email: string, count = 1): Promise<Mail> {
  let found: Mail | null = null
  await expect(async () => {
    const res = await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
    const body = (await res.json()) as { messages: { ID: string }[] }
    expect(body.messages.length).toBeGreaterThanOrEqual(count)
    // Newest first.
    const msg = (await (await fetch(`${MAIL}/api/v1/message/${body.messages[0]!.ID}`)).json()) as {
      HTML: string
      Text: string
      Subject: string
    }
    const href = /href="([^"]+)"/.exec(msg.HTML)?.[1]
    expect(href).toBeTruthy()
    found = { link: href!.replaceAll('&amp;', '&'), text: msg.Text, html: msg.HTML, subject: msg.Subject }
  }).toPass({ timeout: 15_000 })
  return found!
}

const sentText = (email: string) => `We sent a sign-in link to ${email}.`
const CHECK_EMAIL_NOTE = 'Open the link to sign in. It works once, for 1 hour.'
const LINK_EXPIRED = 'This sign-in link has expired or was already used. Send a new email.'
const CONFIRM_TEXT = "This sign-in link wasn't requested on this device. Continue only if you asked for it."
const CONFIRM_DATA = 'Your workouts on this device will be added to this account.'

/** On /account as a guest: asks for an email and waits for the check-email step (link spec AC1). */
async function requestEmail(page: Page, email: string) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await spaceSend(page, email)
  await button(page, 'Email me a sign-in link').click()
  await expect(page.getByText(sentText(email), { exact: true })).toBeVisible()
}

/** Signs in with the email link, opened where it was asked for; ends wherever the app goes (home or onboarding). */
async function signIn(page: Page, email: string, opts: { from?: 'account' | 'intro' } = {}) {
  const before = await mailCount(email)
  if (opts.from === 'intro') {
    await page.goto('/')
    await link(page, INTRO_LINK).click()
  } else {
    await page.goto('/account')
  }
  await expect(h1(page, 'Account')).toBeVisible()
  await requestEmail(page, email)
  const mail = await waitForMail(email, before + 1)
  await page.goto(mail.link)
  await expect(page).not.toHaveURL(/\/account/, { timeout: 15_000 })
}

/** Opens /account and waits until everything on this device is synced. */
async function waitSynced(page: Page) {
  await page.goto('/account')
  await expect(page.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })
}

/** The home screen's main content as text, for comparing two devices. */
async function homeText(page: Page): Promise<string> {
  await page.goto('/')
  await expect(h1(page, 'PlainFit')).toBeVisible()
  return page.getByRole('main').innerText()
}

/** The history list's workout links. */
async function historyLinks(page: Page): Promise<string[]> {
  await page.goto('/history')
  await expect(h1(page, 'History')).toBeVisible()
  return page.getByRole('link', { name: /^Workout [AB]: .* · / }).allInnerTexts()
}

// ---------------------------------------------------------------------------
// Entry points (AC1-AC3, AC29)
// ---------------------------------------------------------------------------

test.describe('entry points', () => {
  test('AC2, AC3: the intro links a guest to /account, which shows the sign-in options; Back returns to the intro', async ({ browser }) => {
    const { context, page } = await device(browser)
    await page.goto('/')
    await expect(page).toHaveURL(/\/onboarding$/)
    await expect(button(page, 'Start placement test')).toBeVisible()
    await link(page, INTRO_LINK).click()
    await expect(page).toHaveURL(/\/account$/)
    await expect(h1(page, 'Account')).toBeVisible()
    await expect(page.getByText(GUEST_TEXT, { exact: true })).toBeVisible()
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible()
    await expect(button(page, 'Email me a sign-in link')).toBeVisible()
    await link(page, 'Back').click()
    await expect(page).toHaveURL(/\/onboarding$/)
    await context.close()
  })

  test('AC1, AC29: home links to /account; a guest makes no request to the account server', async ({ browser }) => {
    const { context, page } = await device(browser)
    const requests: string[] = []
    page.on('request', (r) => {
      if (AUTH_SERVER.test(r.url())) requests.push(r.url())
    })
    await onboard(page)
    await quickWorkout(page)
    await page.goto('/history')
    await expect(h1(page, 'History')).toBeVisible()
    await page.goto('/')
    await expect(link(page, 'History')).toBeVisible()
    await link(page, 'Account').click()
    await expect(page).toHaveURL(/\/account$/)
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await link(page, 'Back').click()
    await expect(h1(page, 'PlainFit')).toBeVisible()
    expect(requests).toEqual([])
    await context.close()
  })
})

// ---------------------------------------------------------------------------
// Signing in (AC4-AC9, AC11)
// ---------------------------------------------------------------------------

test.describe('signing in', () => {
  test('AC5: an invalid address sends nothing and keeps the value', async ({ browser }) => {
    const { context, page } = await device(browser)
    let sent = 0
    page.on('request', (r) => {
      if (r.url().includes('/auth/v1/otp')) sent++
    })
    await page.goto('/account')
    for (const value of ['', 'abc', 'a@']) {
      await page.getByLabel('Email', { exact: true }).fill(value)
      await button(page, 'Email me a sign-in link').click()
      await expect(alertBox(page)).toHaveText('Enter a valid email address.')
      await expect(page.getByLabel('Email', { exact: true })).toHaveValue(value)
    }
    expect(sent).toBe(0)
    await context.close()
  })

  test('AC8: offline, "Continue with Google" shows the offline alert and stays', async ({ browser }) => {
    const { context, page } = await device(browser)
    await page.goto('/account')
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await context.setOffline(true)
    await button(page, 'Continue with Google').click()
    await expect(alertBox(page)).toHaveText(OFFLINE_SIGN_IN)
    await expect(page).toHaveURL(/\/account/)
    await context.close()
  })

  test('AC9: a workout in progress blocks sign-in, and a link opened meanwhile does not sign in', async ({ browser }) => {
    const { context, page } = await device(browser)
    await onboard(page)
    const email = freshEmail('blocked')
    await page.goto('/account')
    await requestEmail(page, email)
    const mail = await waitForMail(email, 1)

    await page.goto('/')
    await startWorkout(page)
    await page.goto('/account')
    await expect(page.getByText(BLOCKED, { exact: true })).toBeVisible()
    await expect(button(page, 'Continue with Google')).toHaveCount(0)
    await expect(page.getByLabel('Email', { exact: true })).toHaveCount(0)

    await page.goto(mail.link)
    await expect(page.getByText(BLOCKED, { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Resume workout' }).or(button(page, 'Resume workout')).click()
    await expect(page).toHaveURL(/\/workout$/)

    // Not signed in: after ending the workout, /account shows the guest options.
    await button(page, 'Log set').click()
    await skipRest(page)
    await endWorkout(page)
    await page.goto('/account')
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await expect(page.getByText(/^Signed in as/)).toHaveCount(0)
    await context.close()
  })

  test('AC4: "Continue with Google" leaves the app for Google sign-in', async ({ browser }) => {
    const { context, page } = await device(browser)
    await page.route('**/auth/v1/authorize**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title><h1>Google sign-in</h1>' }),
    )
    await page.goto('/account')
    const leaving = page.waitForRequest((r) => r.url().includes('/auth/v1/authorize') && r.url().includes('provider=google'))
    await button(page, 'Continue with Google').click()
    await leaving
    await expect(page.getByRole('heading', { name: 'Google sign-in' })).toBeVisible()
    await context.close()
  })

  test('AC4: cancelling at Google returns to /account with no message; another failure shows its alert', async ({ browser }) => {
    const { context, page } = await device(browser)
    let outcome = 'access_denied'
    await page.route('**/auth/v1/authorize**', (route) =>
      route.fulfill({
        status: 302,
        headers: {
          location: `${BASE_URL}/account?error=${outcome}&error_description=${outcome === 'access_denied' ? 'User+cancelled' : 'Unable+to+exchange+external+code'}`,
        },
      }),
    )
    await page.goto('/account')
    await button(page, 'Continue with Google').click()
    await expect(page).toHaveURL(/\/account/)
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await expect(alertBox(page)).toHaveCount(0)

    outcome = 'server_error'
    await button(page, 'Continue with Google').click()
    await expect(alertBox(page)).toHaveText("Couldn't sign in with Google. Try again.")
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await context.close()
  })

  test('AC11: stays signed in after a reload, a new tab, reopening, offline and 30 days', async ({ browser }) => {
    const { context, page } = await device(browser)
    await onboard(page)
    const email = freshEmail('stay')
    await signIn(page, email)
    const signedIn = (p: Page) => expect(p.getByText(`Signed in as ${email}`, { exact: true })).toBeVisible()

    await page.goto('/account')
    await signedIn(page)
    await page.reload()
    await signedIn(page)

    const tab = await context.newPage()
    await tab.goto('/account')
    await signedIn(tab)
    await page.close() // close and reopen
    const reopened = await context.newPage()
    await reopened.goto('/account')
    await signedIn(reopened)
    await tab.close()

    await cacheApp(reopened)
    await context.setOffline(true)
    await reopened.goto('/account')
    await signedIn(reopened)
    await expect(reopened.getByText(SYNC_OFFLINE, { exact: true })).toBeVisible()
    await context.setOffline(false)

    await reopened.clock.setSystemTime(new Date('2027-01-01T09:00:00Z'))
    await reopened.goto('/account')
    await signedIn(reopened)
    await expect(reopened.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })
    await context.close()
  })
})

// ---------------------------------------------------------------------------
// Sync (AC12-AC19)
// ---------------------------------------------------------------------------

test.describe('sync', () => {
  test('AC12, AC13: a first sign-in uploads; a second device gets an identical home, history and targets', async ({ browser }) => {
    const email = freshEmail('first')
    const a = await device(browser)
    await onboard(a.page)
    await playWorkoutA(a.page)
    await goHomeAt(a.page, '2026-12-29T10:00:00Z')
    await button(a.page, 'Not now').click()
    await expect(h2(a.page, 'Time for a placement retest')).toHaveCount(0)
    const before = await homeText(a.page)

    await signIn(a.page, email)
    await expect(h1(a.page, 'PlainFit')).toBeVisible()
    expect(await homeText(a.page)).toBe(before)
    await waitSynced(a.page)

    const b = await device(browser, '2026-12-29T10:00:00Z')
    await signIn(b.page, email, { from: 'intro' })
    await expect(b.page).toHaveURL(`${BASE_URL}/`)
    await expect(button(b.page, 'Start placement test')).toHaveCount(0)
    expect(await homeText(b.page)).toBe(before)
    await expect(h2(b.page, 'Time for a placement retest')).toHaveCount(0)
    expect(await historyLinks(b.page)).toEqual(await historyLinks(a.page))
    await expect(b.page.getByRole('figure', { name: 'Bodyweight Squat progress' })).toBeVisible()

    // AC13: the next Workout B starts with the same exercise and target on both.
    for (const p of [a.page, b.page]) {
      await p.goto('/')
      await startWorkout(p)
    }
    await expect(h1(b.page, /.+/)).toHaveText(await h1(a.page, /.+/).innerText())
    await expect(target(b.page)).toHaveText(await target(a.page).innerText())
    await Promise.all([a.context.close(), b.context.close()])
  })

  test('AC14: an empty account on a fresh device opens onboarding without the link; the placement syncs', async ({ browser }) => {
    const email = freshEmail('empty')
    const a = await device(browser)
    await signIn(a.page, email)
    await expect(a.page).toHaveURL(/\/onboarding$/)
    await expect(link(a.page, INTRO_LINK)).toHaveCount(0)
    await placement(a.page, P1)
    await waitSynced(a.page)

    const b = await device(browser)
    await signIn(b.page, email)
    await expect(b.page).toHaveURL(`${BASE_URL}/`)
    await expect(button(b.page, 'Start workout')).toBeVisible()
    await expect(b.page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    await Promise.all([a.context.close(), b.context.close()])
  })

  test('AC15: a guest with data signing in keeps both workouts and takes the account\'s program; sound stays', async ({ browser }) => {
    const email = freshEmail('merge')
    const a = await device(browser)
    await onboard(a.page, P1)
    await playWorkoutA(a.page)
    await signIn(a.page, email)
    await waitSynced(a.page)
    const aHome = await homeText(a.page)
    const aNext = await exerciseList(a.page).allInnerTexts()
    expect(aHome).toContain('Beginner Full Body')

    const b = await device(browser, '2026-12-02T09:00:00Z')
    await onboard(b.page, P2)
    await startWorkout(b.page)
    await button(b.page, 'Log set').click()
    await expect(h1(b.page, 'Rest')).toBeVisible()
    await b.page.getByRole('switch', { name: 'Sound' }).click()
    await expect(b.page.getByRole('switch', { name: 'Sound' })).not.toBeChecked()
    await button(b.page, 'Skip rest').click()
    await endWorkout(b.page)

    await b.page.clock.setSystemTime(new Date('2026-12-03T09:00:00Z'))
    await signIn(b.page, email)
    await expect(h1(b.page, 'PlainFit')).toBeVisible()
    await waitSynced(b.page)
    await a.page.reload()

    for (const p of [a.page, b.page]) {
      const text = await homeText(p)
      expect(text).toContain('Beginner Full Body')
      expect(text).not.toContain('Intermediate Full Body')
      expect(await exerciseList(p).allInnerTexts()).toEqual(aNext)
      // The reload's sync may still be pulling; the list updates when it lands.
      await p.goto('/history')
      await expect(p.getByRole('link', { name: /^Workout [AB]: .* · / })).toHaveCount(2, { timeout: 20_000 })
      const workouts = await historyLinks(p)
      expect(workouts).toHaveLength(2)
      expect(workouts[0]).toMatch(/· Dec 2$/)
      expect(workouts[1]).toMatch(/· Dec 1$/)
      for (const name of workouts) {
        await p.goto('/history')
        await p.getByRole('link', { name, exact: true }).click()
        await expect(h1(p, name.split(' · ')[0]!)).toBeVisible()
      }
    }

    // Device B's sound setting stays off.
    await b.page.goto('/')
    await startWorkout(b.page)
    await button(b.page, 'Log set').click()
    await expect(h1(b.page, 'Rest')).toBeVisible()
    await expect(b.page.getByRole('switch', { name: 'Sound' })).not.toBeChecked()
    await Promise.all([a.context.close(), b.context.close()])
  })

  test('AC16: a workout played on one device shows on the other after a reload', async ({ browser }) => {
    const email = freshEmail('ongoing')
    const a = await device(browser)
    await onboard(a.page)
    await playWorkoutA(a.page)
    await signIn(a.page, email)
    await waitSynced(a.page)
    const b = await device(browser, '2026-12-02T09:00:00Z')
    await signIn(b.page, email)
    await expect(b.page.getByText(`Next workout: ${WORKOUT_B}`)).toBeVisible()

    await goHomeAt(a.page, '2026-12-03T09:00:00Z')
    await playWorkoutB(a.page)
    await waitSynced(a.page)

    await b.page.clock.setSystemTime(new Date('2026-12-03T12:00:00Z'))
    await b.page.reload()
    await expect(h2(b.page, 'Last workout')).toBeVisible()
    await expect(link(b.page, `${WORKOUT_B} · Dec 3`)).toBeVisible()
    await expect(b.page.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
    await Promise.all([a.context.close(), b.context.close()])
  })

  test('AC17: offline changes are kept across a reopen and sync once online, with no action', async ({ browser }) => {
    const email = freshEmail('offline-sync')
    const a = await device(browser)
    await onboard(a.page)
    await playWorkoutA(a.page)
    await signIn(a.page, email)
    await waitSynced(a.page)
    const b = await device(browser, '2026-12-02T09:00:00Z')
    await signIn(b.page, email)

    await a.page.goto('/')
    await cacheApp(a.page)
    await a.context.setOffline(true)
    await goHomeAt(a.page, '2026-12-03T09:00:00Z')
    await playWorkoutB(a.page)
    await a.page.close()
    const reopened = await a.context.newPage()
    await reopened.goto('/')
    await expect(link(reopened, `${WORKOUT_B} · Dec 3`)).toBeVisible()
    await a.context.setOffline(false) // stays on home: no user action

    await b.page.clock.setSystemTime(new Date('2026-12-03T12:00:00Z'))
    await expect(async () => {
      await b.page.reload()
      await expect(link(b.page, `${WORKOUT_B} · Dec 3`)).toBeVisible({ timeout: 1000 })
    }).toPass({ timeout: 30_000 })
    await Promise.all([a.context.close(), b.context.close()])
  })

  test('AC18: offline conflicts: both workouts kept, the later level change wins', async ({ browser }) => {
    const email = freshEmail('conflict')
    const a = await device(browser)
    await onboard(a.page)
    await playWorkoutA(a.page)
    await signIn(a.page, email)
    await waitSynced(a.page)
    const b = await device(browser, '2026-12-01T12:00:00Z')
    await signIn(b.page, email)
    await expect(b.page.getByText(`Next workout: ${WORKOUT_B}`)).toBeVisible()
    for (const d of [a, b]) {
      await d.page.goto('/')
      await cacheApp(d.page)
      await d.context.setOffline(true)
    }

    // Device A, 09:00: Knee Push-up 10, 10 → level up to Push-up.
    await goHomeAt(a.page, '2026-12-03T09:00:00Z')
    await startWorkout(a.page)
    await repsSlot(a.page, [null, null]) // Bodyweight Squat
    await expect(h1(a.page, 'Knee Push-up')).toBeVisible()
    await repsSlot(a.page, [10, 10])
    await button(a.page, 'End workout').click()
    await dialog(a.page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
    await expect(a.page.getByText('Level up: Knee Push-up → Push-up')).toBeVisible()
    await button(a.page, 'Done').click()

    // Device B, 10:00: too hard on Knee Push-up → Incline Push-up.
    await goHomeAt(b.page, '2026-12-03T10:00:00Z')
    await startWorkout(b.page)
    await repsSlot(b.page, [null, null]) // Bodyweight Squat
    await expect(h1(b.page, 'Knee Push-up')).toBeVisible()
    await button(b.page, 'Too hard / pain').click()
    await dialog(b.page, 'Switch to an easier variant?').getByRole('button', { name: 'Switch to easier' }).click()
    await expect(h1(b.page, 'Incline Push-up')).toBeVisible()
    await repsSlot(b.page, [null, null])
    await endWorkout(b.page)

    await a.context.setOffline(false)
    await waitSynced(a.page)
    await b.context.setOffline(false)
    await waitSynced(b.page)
    await waitSynced(a.page)

    for (const p of [a.page, b.page]) {
      const workouts = await historyLinks(p)
      expect(workouts.filter((w) => w.endsWith('· Dec 3'))).toHaveLength(2)
      await p.goto('/')
      await expect(p.getByText(`Next workout: ${WORKOUT_A}`)).toBeVisible()
      const exercises = await exerciseList(p).allInnerTexts()
      expect(exercises.some((e) => e.startsWith('Incline Push-up'))).toBe(true)
      expect(exercises.some((e) => /^Push-up\b/.test(e))).toBe(false)
    }
    await Promise.all([a.context.close(), b.context.close()])
  })

  test('AC19: two workouts in progress: the later one stays, the earlier one is ended into history', async ({ browser }) => {
    const email = freshEmail('two-active')
    const a = await device(browser)
    await onboard(a.page)
    await signIn(a.page, email)
    await waitSynced(a.page)
    const b = await device(browser, '2026-12-01T12:00:00Z')
    await signIn(b.page, email)
    for (const d of [a, b]) {
      await d.page.goto('/')
      await cacheApp(d.page)
      await d.context.setOffline(true)
    }
    await goHomeAt(a.page, '2026-12-02T09:00:00Z')
    await startWorkout(a.page)
    await button(a.page, 'Log set').click()
    await expect(h1(a.page, 'Rest')).toBeVisible()
    await goHomeAt(b.page, '2026-12-02T10:00:00Z')
    await startWorkout(b.page)
    await button(b.page, 'Log set').click()
    await expect(h1(b.page, 'Rest')).toBeVisible()

    await a.context.setOffline(false)
    await waitSynced(a.page)
    await b.context.setOffline(false)
    await waitSynced(b.page)
    await waitSynced(a.page)

    for (const p of [a.page, b.page]) {
      await p.goto('/')
      await expect(p.getByText('Workout in progress')).toBeVisible()
      expect(await historyLinks(p)).toEqual([`${WORKOUT_A} · Dec 2`])
    }
    await Promise.all([a.context.close(), b.context.close()])
  })
})

// ---------------------------------------------------------------------------
// Account screen, sign out, delete (AC20-AC24)
// ---------------------------------------------------------------------------

test.describe('account screen', () => {
  test('AC20, AC21, AC22: the signed-in view and status; sign out clears the device; signing in again brings data back', async ({ browser }) => {
    const email = freshEmail('signout')
    const { context, page } = await device(browser)
    await onboard(page)
    await playWorkoutA(page)
    await signIn(page, email)
    await page.goto('/account')
    await expect(h1(page, 'Account')).toBeVisible()
    await expect(link(page, 'Back')).toBeVisible()
    await expect(page.getByText(`Signed in as ${email}`, { exact: true })).toBeVisible()
    await expect(page.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(button(page, 'Sign out')).toBeVisible()
    await expect(button(page, 'Delete account')).toBeVisible()

    // AC21: a failed sync while online, then Try again.
    await page.route('**/rest/v1/**', (route) => route.fulfill(fake(500, { code: 'XX000', message: 'boom' })))
    await page.reload()
    await expect(page.getByText(SYNC_FAILED, { exact: true })).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('boom')).toHaveCount(0)
    await page.unroute('**/rest/v1/**')
    await button(page, 'Try again').click()
    await expect(page.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })

    // AC21: offline.
    await context.setOffline(true)
    await expect(page.getByText(SYNC_OFFLINE, { exact: true })).toBeVisible()
    await context.setOffline(false)
    await expect(page.getByText(SYNCED, { exact: true })).toBeVisible({ timeout: 20_000 })

    // AC22: the dialog, Cancel focused, then sign out.
    await button(page, 'Sign out').click()
    const d = dialog(page, 'Sign out?')
    await expect(d).toContainText("Your workouts stay in your account. This device's copy is removed. Sign in again to see them here.")
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await d.getByRole('button', { name: 'Cancel' }).click()
    await expect(d).toHaveCount(0)
    await button(page, 'Sign out').click()
    await d.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page).toHaveURL(/\/onboarding$/)
    await expect(link(page, INTRO_LINK)).toBeVisible()
    await page.goto('/history')
    await expect(page).toHaveURL(/\/onboarding$/)

    await signIn(page, email)
    await expect(h1(page, 'PlainFit')).toBeVisible()
    await expect(link(page, `${WORKOUT_A} · Dec 1`)).toBeVisible()
    await context.close()
  })

  test('AC22, AC23: offline with unsynced changes, the dialog warns; sign out works offline; sound stays', async ({ browser }) => {
    const email = freshEmail('unsynced')
    const { context, page } = await device(browser)
    await onboard(page)
    await signIn(page, email)
    await waitSynced(page)
    await page.goto('/')
    await cacheApp(page)
    await context.setOffline(true)
    await startWorkout(page)
    await button(page, 'Log set').click()
    await expect(h1(page, 'Rest')).toBeVisible()
    await page.getByRole('switch', { name: 'Sound' }).click()
    await expect(page.getByRole('switch', { name: 'Sound' })).not.toBeChecked()
    await button(page, 'Skip rest').click()
    await endWorkout(page)

    await link(page, 'Account').click()
    await expect(page.getByText(SYNC_OFFLINE, { exact: true })).toBeVisible()
    await button(page, 'Sign out').click()
    const d = dialog(page, 'Sign out?')
    await expect(d).toContainText(
      "Some changes haven't synced yet. Signing out now loses them. Connect to the internet first to keep them.",
    )
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await d.getByRole('button', { name: 'Sign out anyway' }).click()
    await expect(page).toHaveURL(/\/onboarding$/)
    await expect(link(page, INTRO_LINK)).toBeVisible()

    // The sound setting stayed on the device.
    await placement(page, P1)
    await startWorkout(page)
    await button(page, 'Log set').click()
    await expect(h1(page, 'Rest')).toBeVisible()
    await expect(page.getByRole('switch', { name: 'Sound' })).not.toBeChecked()
    await context.close()
  })

  test('AC24: delete offline and on failure keeps the dialog; delete signs out every device; the email starts a new account', async ({ browser }) => {
    const email = freshEmail('delete')
    const a = await device(browser)
    await onboard(a.page)
    await playWorkoutA(a.page)
    await signIn(a.page, email)
    await waitSynced(a.page)
    const b = await device(browser, '2026-12-01T12:00:00Z')
    await signIn(b.page, email)
    await expect(h1(b.page, 'PlainFit')).toBeVisible()

    await a.page.goto('/account')
    await button(a.page, 'Delete account').click()
    const d = dialog(a.page, 'Delete account?')
    await expect(d).toContainText(
      "This permanently deletes your account and all your workouts, on every device. This can't be undone.",
    )
    await expect(d.getByRole('button', { name: 'Cancel' })).toBeFocused()

    await a.context.setOffline(true)
    await d.getByRole('button', { name: 'Delete account' }).click()
    await expect(d.getByRole('alert')).toHaveText("You're offline. Connect to the internet to delete your account.")
    await expect(d).toBeVisible()
    await a.context.setOffline(false)

    await a.page.route('**/rest/v1/rpc/delete_my_account**', (route) =>
      route.fulfill(fake(500, { code: 'XX000', message: 'boom' })),
    )
    await d.getByRole('button', { name: 'Delete account' }).click()
    await expect(d.getByRole('alert')).toHaveText("Couldn't delete your account. Try again.")
    await expect(d).toBeVisible()
    await a.page.unroute('**/rest/v1/rpc/delete_my_account**')

    await d.getByRole('button', { name: 'Delete account' }).click()
    await expect(a.page).toHaveURL(/\/onboarding$/)
    await expect(link(a.page, INTRO_LINK)).toBeVisible()

    // Device B is signed out at its next sync.
    await expect(async () => {
      await b.page.goto('/')
      await expect(b.page).toHaveURL(/\/onboarding$/, { timeout: 2000 })
    }).toPass({ timeout: 30_000 })
    await expect(link(b.page, INTRO_LINK)).toBeVisible()

    // The same email now starts a new, empty account.
    await signIn(b.page, email)
    await expect(b.page).toHaveURL(/\/onboarding$/)
    await expect(link(b.page, INTRO_LINK)).toHaveCount(0)
    await Promise.all([a.context.close(), b.context.close()])
  })
})

// ---------------------------------------------------------------------------
// Privacy and errors (AC25-AC27)
// ---------------------------------------------------------------------------

test.describe('privacy and errors', () => {
  test('AC25: after A signs out, B signing in on the same device sees none of A\'s data', async ({ browser }) => {
    const emailA = freshEmail('user-a')
    const emailB = freshEmail('user-b')
    const { context, page } = await device(browser)
    await onboard(page)
    await playWorkoutA(page)
    await signIn(page, emailA)
    await waitSynced(page)
    await button(page, 'Sign out').click()
    await dialog(page, 'Sign out?').getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(page).toHaveURL(/\/onboarding$/)

    await signIn(page, emailB)
    await expect(page).toHaveURL(/\/onboarding$/)
    await page.goto('/history')
    await expect(page).toHaveURL(/\/onboarding$/)
    await page.goto('/account')
    await expect(page.getByText(`Signed in as ${emailB}`, { exact: true })).toBeVisible()
    await context.close()
  })

  test('AC26: when the browser clears the site data, the app opens on the intro, and signing in brings everything back', async ({ browser }) => {
    const email = freshEmail('cleared')
    const { context, page } = await device(browser)
    await onboard(page)
    await playWorkoutA(page)
    await signIn(page, email)
    await waitSynced(page)

    await page.evaluate(async () => {
      localStorage.clear()
      sessionStorage.clear()
      const dbs = await indexedDB.databases()
      await Promise.all(
        dbs.map(
          (db) =>
            new Promise<void>((resolve, reject) => {
              const req = indexedDB.deleteDatabase(db.name!)
              req.onsuccess = () => resolve()
              req.onerror = () => reject(req.error)
            }),
        ),
      )
    })
    await page.goto('/')
    await expect(page).toHaveURL(/\/onboarding$/)
    await expect(link(page, INTRO_LINK)).toBeVisible()

    await signIn(page, email, { from: 'intro' })
    await expect(h1(page, 'PlainFit')).toBeVisible()
    await expect(link(page, `${WORKOUT_A} · Dec 1`)).toBeVisible()
    await expect(page.getByText(`Next workout: ${WORKOUT_B}`)).toBeVisible()
    await context.close()
  })

  test('AC27: a failed download keeps the user on /account, signed in, with Try again; local data untouched', async ({ browser }) => {
    const email = freshEmail('download')
    const { context, page } = await device(browser)
    await onboard(page)
    await playWorkoutA(page)
    const before = await homeText(page)

    await page.route('**/rest/v1/**', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill(fake(500, { code: 'XX000', message: 'boom' }))
        : route.continue(),
    )
    const sent = await mailCount(email)
    await page.goto('/account')
    await requestEmail(page, email)
    const mail = await waitForMail(email, sent + 1)
    await page.goto(mail.link)
    await expect(alertBox(page)).toContainText(DOWNLOAD_FAILED)
    await expect(page.getByText('boom')).toHaveCount(0)
    await expect(page).toHaveURL(/\/account/)
    await expect(page.getByText(`Signed in as ${email}`, { exact: true })).toBeVisible()
    await expect(alertBox(page).getByRole('button', { name: 'Try again' })).toBeVisible()

    // Still the same after a reload.
    await page.reload()
    await expect(alertBox(page)).toContainText(DOWNLOAD_FAILED)
    expect(await homeText(page)).toBe(before)

    await page.unroute('**/rest/v1/**')
    await page.goto('/account')
    await alertBox(page).getByRole('button', { name: 'Try again' }).click()
    await expect(page).toHaveURL(`${BASE_URL}/`)
    expect(await homeText(page)).toBe(before)
    await waitSynced(page)
    await context.close()
  })
})

// ---------------------------------------------------------------------------
// Email sign-in with a link only (specs/features/20261208-0829-email-link-only-sign-in.md)
// ---------------------------------------------------------------------------

test.describe('email link sign-in', () => {
  /** Asks for a link on a fresh guest device and returns it. */
  async function linkFor(browser: Browser, email: string) {
    const asker = await device(browser)
    await asker.page.goto('/account')
    const before = await mailCount(email)
    await requestEmail(asker.page, email)
    const mail = await waitForMail(email, before + 1)
    return { asker, mail }
  }

  test('link AC1, AC2, AC12: the check-email step has no code; the email has only a link; a different email keeps the address', async ({ browser }) => {
    const { context, page } = await device(browser)
    const email = freshEmail('step')
    await page.goto('/account')
    await requestEmail(page, email)
    await expect(page.getByText(CHECK_EMAIL_NOTE, { exact: true })).toBeVisible()
    await expect(button(page, 'Send again')).toBeVisible()
    await expect(button(page, 'Use a different email')).toBeVisible()
    await expect(page.getByLabel('6-digit code')).toHaveCount(0)
    await expect(button(page, 'Sign in')).toHaveCount(0)
    for (const gone of [
      'We sent a sign-in link and a 6-digit code to',
      'Open the link on this device, or enter the code here.',
      "That code didn't work. Check it, or send a new email.",
      'Open the link on the device where you asked for it, or enter the code from the email there.',
    ]) {
      await expect(page.getByText(gone)).toHaveCount(0)
    }

    // AC2, new address: a link and no 6-digit number; it says once, 1 hour, ignore.
    const first = await waitForMail(email, 1)
    expect(first.text).not.toMatch(/\b\d{6}\b/)
    expect(first.html).not.toMatch(/>\s*\d{6}\s*</)
    expect(first.text).toContain('The link works once, for 1 hour.')
    expect(first.text).toContain("If you didn't ask to sign in, ignore this email.")

    await button(page, 'Use a different email').click()
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email)

    // AC3: opened where it was asked for → signed in, no dialog (new empty account → onboarding).
    await page.goto(first.link)
    await expect(dialog(page, `Sign in as ${email}?`)).toHaveCount(0)
    await expect(page).toHaveURL(/\/onboarding$/)

    // AC2, existing account: the same kind of email.
    const other = await device(browser)
    await other.page.goto('/account')
    await requestEmail(other.page, email)
    const second = await waitForMail(email, 2)
    expect(second.text).not.toMatch(/\b\d{6}\b/)
    expect(second.subject).toBe(first.subject)
    expect(second.link).toMatch(/\/account\?/)
    await Promise.all([context.close(), other.context.close()])
  })

  test('link AC3, AC13: a link opened in the browser that asked signs in and opens home; it stays signed in after a reload', async ({ browser }) => {
    const { context, page } = await device(browser)
    await onboard(page)
    const email = freshEmail('same')
    await signIn(page, email)
    await expect(page).toHaveURL(`${BASE_URL}/`)
    await expect(h1(page, 'PlainFit')).toBeVisible()
    await page.reload()
    await page.goto('/account')
    await expect(page.getByText(`Signed in as ${email}`, { exact: true })).toBeVisible()
    await context.close()
  })

  test('link AC15: a new tab of the browser that asked signs in without the dialog', async ({ browser }) => {
    const { context, page } = await device(browser)
    const email = freshEmail('tab')
    await page.goto('/account')
    await requestEmail(page, email)
    const mail = await waitForMail(email, 1)
    const tab = await context.newPage()
    await instrument(tab)
    await tab.goto(mail.link)
    await expect(tab).toHaveURL(/\/onboarding$/)
    await expect(dialog(tab, `Sign in as ${email}?`)).toHaveCount(0)
    await tab.goto('/account')
    await expect(tab.getByText(`Signed in as ${email}`, { exact: true })).toBeVisible()
    await context.close()
  })

  test('link AC4, AC15: another device asks first (no data: no workouts line, Cancel focused); Sign in signs it in; the asker stays a guest', async ({ browser }) => {
    const email = freshEmail('cross')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await b.page.goto(mail.link)
    const box = dialog(b.page, `Sign in as ${email}?`)
    await expect(box).toBeVisible()
    await expect(box.getByText(CONFIRM_TEXT, { exact: true })).toBeVisible()
    await expect(box.getByText(CONFIRM_DATA)).toHaveCount(0)
    await expect(box.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused()
    await expect(b.page).toHaveURL(`${BASE_URL}/account`) // AC19
    await box.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(b.page).toHaveURL(/\/onboarding$/) // empty account, empty device → onboarding
    await b.page.goto('/account')
    await expect(b.page.getByText(`Signed in as ${email}`, { exact: true })).toBeVisible()

    // Device A: still on the check-email step, and a guest after a reload.
    await expect(asker.page.getByText(sentText(email), { exact: true })).toBeVisible()
    await asker.page.reload()
    await expect(button(asker.page, 'Continue with Google')).toBeVisible()
    await expect(asker.page.getByText(/^Signed in as/)).toHaveCount(0)
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC4, AC15: with local data the dialog says the workouts will be added; Sign in merges them into the account', async ({ browser }) => {
    const email = freshEmail('crossdata')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await onboard(b.page, P1)
    await playWorkoutA(b.page)
    const before = await historyLinks(b.page)
    await b.page.goto(mail.link)
    const box = dialog(b.page, `Sign in as ${email}?`)
    await expect(box.getByText(CONFIRM_DATA, { exact: true })).toBeVisible()
    await box.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(b.page).toHaveURL(`${BASE_URL}/`)
    await waitSynced(b.page)
    expect(await historyLinks(b.page)).toEqual(before)
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC15: a browser that asked for another address still gets the dialog', async ({ browser }) => {
    const email = freshEmail('wanted')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await b.page.goto('/account')
    await requestEmail(b.page, freshEmail('otheraddr'))
    await b.page.goto(mail.link)
    await expect(dialog(b.page, `Sign in as ${email}?`)).toBeVisible()
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC16: Cancel leaves a guest with data unchanged and no message; the link is spent', async ({ browser }) => {
    const email = freshEmail('cancel')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await onboard(b.page, P1)
    const before = await homeText(b.page)
    await b.page.goto(mail.link)
    const box = dialog(b.page, `Sign in as ${email}?`)
    await box.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(box).toHaveCount(0)
    await expect(button(b.page, 'Email me a sign-in link')).toBeVisible()
    await expect(alertBox(b.page)).toHaveCount(0)
    await b.page.reload()
    await expect(button(b.page, 'Continue with Google')).toBeVisible()
    await expect(b.page.getByText(/^Signed in as/)).toHaveCount(0)
    expect(await homeText(b.page)).toBe(before)

    await b.page.goto(mail.link)
    await expect(alertBox(b.page)).toHaveText(LINK_EXPIRED)
    await expect(dialog(b.page, `Sign in as ${email}?`)).toHaveCount(0)
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC16: Escape closes the dialog like Cancel', async ({ browser }) => {
    const email = freshEmail('escape')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await b.page.goto(mail.link)
    await expect(dialog(b.page, `Sign in as ${email}?`)).toBeVisible()
    await b.page.keyboard.press('Escape')
    await expect(dialog(b.page, `Sign in as ${email}?`)).toHaveCount(0)
    await expect(button(b.page, 'Continue with Google')).toBeVisible()
    await expect(alertBox(b.page)).toHaveCount(0)
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC17: reloading while the dialog is open leaves a guest; the link is spent', async ({ browser }) => {
    const email = freshEmail('reload')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await onboard(b.page, P1)
    const before = await homeText(b.page)
    await b.page.goto(mail.link)
    await expect(dialog(b.page, `Sign in as ${email}?`)).toBeVisible()
    await b.page.reload()
    await expect(dialog(b.page, `Sign in as ${email}?`)).toHaveCount(0)
    await expect(button(b.page, 'Continue with Google')).toBeVisible()
    await expect(b.page.getByText(/^Signed in as/)).toHaveCount(0)
    expect(await homeText(b.page)).toBe(before)
    await b.page.goto(mail.link)
    await expect(alertBox(b.page)).toHaveText(LINK_EXPIRED)
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC18: offline, Sign in shows the offline alert in the dialog, which stays open', async ({ browser }) => {
    const email = freshEmail('dlgoff')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await b.page.goto(mail.link)
    const box = dialog(b.page, `Sign in as ${email}?`)
    await expect(box).toBeVisible()
    await b.context.setOffline(true)
    await box.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(box.getByRole('alert')).toHaveText(OFFLINE_SIGN_IN)
    await expect(box).toBeVisible()
    await expect(b.page.getByText(/^Signed in as/)).toHaveCount(0)
    await Promise.all([asker.context.close(), b.context.close()])
  })

  test('link AC6, AC7, AC19: Send again voids the earlier link; a used link shows its message on a clean /account; a new email then shows no old alert', async ({ browser }) => {
    const { context, page } = await device(browser)
    const email = freshEmail('again')
    await page.goto('/account')
    await requestEmail(page, email)
    const first = await waitForMail(email, 1)
    await spaceSend(page, email)
    await button(page, 'Send again').click()
    const latest = await waitForMail(email, 2)
    await expect(page.getByText(sentText(email), { exact: true })).toBeVisible()

    // The earlier link no longer works.
    await page.goto(first.link)
    await expect(alertBox(page)).toHaveText(LINK_EXPIRED)
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await expect(page).toHaveURL(`${BASE_URL}/account`)

    // AC19: a new email shows the check-email step with no alert.
    await requestEmail(page, email)
    await expect(alertBox(page)).toHaveCount(0)
    const newest = await waitForMail(email, 3)
    expect(newest.link).not.toBe(latest.link)

    // The newest link signs in; opened again elsewhere it is used.
    await page.goto(newest.link)
    await expect(page).toHaveURL(/\/onboarding$/)
    const third = await device(browser)
    await third.page.goto(newest.link)
    await expect(alertBox(third.page)).toHaveText(LINK_EXPIRED)
    await expect(button(third.page, 'Continue with Google')).toBeVisible()
    await Promise.all([context.close(), third.context.close()])
  })

  test('link AC14: a damaged link shows the expired-link message and no raw error', async ({ browser }) => {
    const { context, page } = await device(browser)
    await page.goto('/account?token_hash=not-a-real-hash&type=email')
    await expect(alertBox(page)).toHaveText(LINK_EXPIRED)
    await expect(page).toHaveURL(`${BASE_URL}/account`)
    await expect(button(page, 'Continue with Google')).toBeVisible()
    await context.close()
  })

  test('link AC8: a failed send and too many emails, on the form and on the check-email step, keep the step and the address', async ({ browser }) => {
    const { context, page } = await device(browser)
    const email = freshEmail('sendfail')
    await page.goto('/account')
    const failWith = async (status: number, code: string) => {
      await page.unroute('**/auth/v1/otp**')
      await page.route('**/auth/v1/otp**', (route) =>
        route.fulfill(fake(status, { code: status, error_code: code, msg: 'x' }, { 'x-sb-error-code': code })),
      )
    }
    await failWith(500, 'unexpected_failure')
    await page.getByLabel('Email', { exact: true }).fill(email)
    await button(page, 'Email me a sign-in link').click()
    await expect(alertBox(page)).toHaveText("Couldn't send the email. Try again.")
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email)
    await failWith(429, 'over_email_send_rate_limit')
    await button(page, 'Email me a sign-in link').click()
    await expect(alertBox(page)).toHaveText('Too many emails. Wait a few minutes and try again.')
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email)

    await page.unroute('**/auth/v1/otp**')
    await requestEmail(page, email)
    for (const [status, code, text] of [
      [500, 'unexpected_failure', "Couldn't send the email. Try again."],
      [429, 'over_email_send_rate_limit', 'Too many emails. Wait a few minutes and try again.'],
    ] as const) {
      await failWith(status, code)
      await button(page, 'Send again').click()
      await expect(alertBox(page)).toHaveText(text)
      await expect(page.getByText(sentText(email), { exact: true })).toBeVisible()
    }
    await context.close()
  })

  test('link AC9: offline, Email me a sign-in link and Send again show only the offline alert, send nothing and keep the address', async ({ browser }) => {
    const { context, page } = await device(browser)
    const email = freshEmail('offline')
    await page.goto('/account')
    await requestEmail(page, email)
    const sent: string[] = []
    page.on('request', (r) => {
      if (AUTH_SERVER.test(r.url())) sent.push(r.url())
    })
    await context.setOffline(true)
    await button(page, 'Send again').click()
    await expect(alertBox(page)).toHaveText(OFFLINE_SIGN_IN)
    await expect(page.getByText(sentText(email), { exact: true })).toBeVisible()
    await button(page, 'Use a different email').click()
    await button(page, 'Email me a sign-in link').click()
    await expect(alertBox(page)).toHaveText(OFFLINE_SIGN_IN)
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(email)
    expect(sent).toEqual([])
    await context.close()
  })

  test('link AC10: a link opened while signed in is ignored; the current account and its data stay', async ({ browser }) => {
    const { context, page } = await device(browser)
    await onboard(page)
    const mine = freshEmail('mine')
    await signIn(page, mine)
    const before = await homeText(page)
    const theirs = freshEmail('theirs')
    const { asker, mail } = await linkFor(browser, theirs)
    await page.goto(mail.link)
    await expect(page.getByText(`Signed in as ${mine}`, { exact: true })).toBeVisible()
    await expect(dialog(page, `Sign in as ${theirs}?`)).toHaveCount(0)
    expect(await homeText(page)).toBe(before)
    await Promise.all([context.close(), asker.context.close()])
  })

  test('link AC11: a link opened on another device with a workout in progress shows the block and does not sign in', async ({ browser }) => {
    const email = freshEmail('busy')
    const { asker, mail } = await linkFor(browser, email)
    const b = await device(browser)
    await onboard(b.page)
    await startWorkout(b.page)
    await b.page.goto(mail.link)
    await expect(b.page.getByText(BLOCKED, { exact: true })).toBeVisible()
    await expect(dialog(b.page, `Sign in as ${email}?`)).toHaveCount(0)
    await expect(b.page.getByText(/^Signed in as/)).toHaveCount(0)
    await Promise.all([asker.context.close(), b.context.close()])
  })
})
