// E2E for specs/features/20261210-0720-hebrew-language-support.md (guest
// criteria). Written from the spec's acceptance criteria and UI contract. Each
// test starts from a fresh browser context (empty IndexedDB) with its own
// locale, and sets up its data through the app. Dates run on Playwright's
// clock, in UTC. Hebrew strings outside the contract's table come from the
// plan's string table, which the spec names as the source of exact wording.

import { expect, test, type Page } from '@playwright/test'

test.use({ timezoneId: 'UTC', locale: 'en-US' })

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const h1 = (page: Page, name: string | RegExp) =>
  page.getByRole('heading', { level: 1, name, exact: typeof name === 'string' })
const spin = (page: Page, name: string | RegExp) => page.getByRole('spinbutton', { name })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

const TO_HEBREW = 'עברית'
const TO_ENGLISH = 'English'

async function expectDocument(page: Page, lang: 'en' | 'he') {
  await expect(page.locator('html')).toHaveAttribute('lang', lang)
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'he' ? 'rtl' : 'ltr')
}

async function stubVibrate(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => true })
  })
}

/**
 * The contract's guest: placement in English with push-ups 10, squats 30,
 * plank 45 (Intermediate, next workout Day A), then home.
 */
async function onboardInEnglish(page: Page, startIso = '2026-12-01T09:00:00Z') {
  await stubVibrate(page)
  await page.clock.install({ time: new Date(startIso) })
  await page.goto('/')
  await button(page, 'Start placement test').click()
  await spin(page, 'Push-ups done').fill('10')
  await button(page, 'Next').click()
  await button(page, 'Start timer').click()
  await page.clock.runFor(60_000)
  await spin(page, 'Squats done').fill('30')
  await button(page, 'Next').click()
  await button(page, 'Start').click()
  await page.clock.runFor(45_000)
  await button(page, 'Stop').click()
  await spin(page, 'Seconds held').fill('45')
  await button(page, 'See my program').click()
  await button(page, 'Go to home').click()
  await expect(button(page, 'Start workout')).toBeVisible()
}

/** A counted workout in English: start, log one set at its target, skip rest, end. */
async function quickWorkoutInEnglish(page: Page) {
  await button(page, 'Start workout').click()
  await button(page, 'Log set').click()
  await button(page, 'Skip rest').click()
  await button(page, 'End workout').click()
  await dialog(page, 'End workout?').getByRole('button', { name: 'End workout' }).click()
  await expect(h1(page, 'Workout done')).toBeVisible()
  await button(page, 'Done').click()
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

/** The same in Hebrew. */
async function quickWorkoutInHebrew(page: Page) {
  await button(page, 'התחל אימון').click()
  await button(page, 'רשום סט').click()
  await button(page, 'דלג על המנוחה').click()
  await button(page, 'סיים אימון').click()
  await dialog(page, 'לסיים את האימון?').getByRole('button', { name: 'סיים אימון' }).click()
  await expect(h1(page, 'האימון הושלם')).toBeVisible()
  await button(page, 'סיום').click()
  await expect(h1(page, 'PlainFit')).toBeVisible()
}

async function goHomeAt(page: Page, iso: string) {
  await page.clock.setSystemTime(new Date(iso))
  await page.goto('/')
}

/**
 * AC9: the Latin-script text left on screen, visible text and accessible
 * names (aria-label, alt, title) together, after removing what the spec allows:
 * "PlainFit", "English", "Google", the user's email and the shape letters.
 */
async function latinLeft(page: Page, email?: string): Promise<string[]> {
  const texts = await page.evaluate(() => {
    const out: string[] = [document.body.innerText]
    for (const el of document.querySelectorAll('[aria-label], [alt], [title]')) {
      for (const attr of ['aria-label', 'alt', 'title']) {
        const value = el.getAttribute(attr)
        if (value) out.push(value)
      }
    }
    for (const el of document.querySelectorAll('svg title')) out.push(el.textContent ?? '')
    return out
  })
  const allowed = ['PlainFit', 'English', 'Google', ...(email ? [email] : [])]
  return texts
    .map((text) => allowed.reduce((rest, word) => rest.replaceAll(word, ''), text))
    // AC9 as amended: the shape letters Y, T, W (Prone Y-T-W) and V (pike cue),
    // standing alone, never inside a word.
    .map((text) => text.replace(/(?<![A-Za-z])[YTWV](?![A-Za-z])/g, ''))
    .flatMap((text) => text.split('\n'))
    .filter((line) => /[A-Za-z]/.test(line))
}

async function expectAllHebrew(page: Page, email?: string) {
  // Soft, so one screen's leftover English doesn't hide the checks after it.
  await expect.soft.poll(() => latinLeft(page, email), { timeout: 5_000 }).toEqual([])
}

/**
 * The choice is saved just after the screen switches. A reload fired by the
 * test within milliseconds of the tap can abort that save, which no person can
 * do; wait the moment a person would take before reloading.
 */
const settle = (page: Page) => page.waitForTimeout(500)

// ---------------------------------------------------------------------------
// Default language (AC1-AC4)
// ---------------------------------------------------------------------------

for (const locale of ['he', 'he-IL', 'iw']) {
  test.describe(`browser language ${locale}`, () => {
    test.use({ locale })

    test(`AC1, AC17: a fresh install opens in Hebrew`, async ({ page }) => {
      await page.goto('/')
      await expect(page).toHaveURL(/\/onboarding$/)
      await expectDocument(page, 'he')
      await expect(page.getByText('אימוני משקל גוף בבית.', { exact: true })).toBeVisible()
      await expect(button(page, 'התחל מבחן התאמה')).toBeVisible()
      await expect(link(page, 'בחר סוגי תרגילים')).toBeVisible()
      await expect(link(page, 'כבר יש לך חשבון? התחבר')).toBeVisible()
      await expect(button(page, TO_ENGLISH)).toBeVisible()
    })
  })
}

for (const locale of ['en-US', 'fr', 'ar']) {
  test.describe(`browser language ${locale}`, () => {
    test.use({ locale })

    test(`AC2, AC17: a fresh install opens in English`, async ({ page }) => {
      await page.goto('/')
      await expect(page).toHaveURL(/\/onboarding$/)
      await expectDocument(page, 'en')
      await expect(button(page, 'Start placement test')).toBeVisible()
      await expect(button(page, TO_HEBREW)).toBeVisible()
    })
  })
}

test.describe('a Hebrew browser', () => {
  test.use({ locale: 'he-IL' })

  test('AC3: an explicit choice wins over the browser language on every later load', async ({ page }) => {
    await page.goto('/onboarding')
    await button(page, TO_ENGLISH).click()
    await expectDocument(page, 'en')
    await settle(page)
    await page.reload()
    await expectDocument(page, 'en')
    await expect(button(page, 'Start placement test')).toBeVisible()
    await page.goto('/')
    await expect(button(page, TO_HEBREW)).toBeVisible()
  })

  test('AC4: a device that never chose keeps following the browser across reloads', async ({ page }) => {
    await page.goto('/onboarding')
    await expectDocument(page, 'he')
    await page.reload()
    await expectDocument(page, 'he')
  })

  test('AC9, AC10, AC12: the placement test and its result in Hebrew', async ({ page }) => {
    await stubVibrate(page)
    await page.clock.install({ time: new Date('2026-12-01T09:00:00Z') })
    await page.goto('/onboarding')
    await expectAllHebrew(page)
    await button(page, 'התחל מבחן התאמה').click()

    await expect(h1(page, 'שכיבות סמיכה')).toBeVisible()
    await expect(link(page, 'חזרה')).toBeVisible()
    await expect(button(page, 'הפחת')).toBeVisible()
    await expect(button(page, 'הוסף')).toBeVisible()
    await expectAllHebrew(page)
    await spin(page, 'שכיבות סמיכה שביצעת').fill('10')
    await button(page, 'הבא').click()

    await expect(h1(page, 'סקוואטים ב־60 שניות')).toBeVisible()
    await expectAllHebrew(page)
    await button(page, 'הפעל טיימר').click()
    await expect(page.getByRole('timer', { name: 'זמן שנותר' })).toContainText('שנ׳')
    await page.clock.runFor(60_000)
    await spin(page, 'סקוואטים שביצעת').fill('30')
    await button(page, 'הבא').click()

    await expect(h1(page, 'החזקת פלאנק')).toBeVisible()
    await button(page, 'התחל').click()
    await expect(page.getByRole('timer', { name: 'זמן החזקה' })).toBeVisible()
    await page.clock.runFor(45_000)
    await button(page, 'עצור').click()
    await spin(page, 'שניות החזקה').fill('45')
    await expectAllHebrew(page)
    await button(page, 'הצג את התוכנית שלי').click()

    await expect(h1(page, 'התוכנית שלך')).toBeVisible()
    await expect(page.getByText('כל הגוף לבינוניים', { exact: true })).toBeVisible()
    await expectAllHebrew(page)
    await button(page, 'למסך הבית').click()
    await expect(button(page, 'התחל אימון')).toBeVisible()
  })
})

// ---------------------------------------------------------------------------
// The language button (AC5-AC8, AC17)
// ---------------------------------------------------------------------------

test('AC6, AC17: one tap switches Home to Hebrew on the same screen, a second tap switches back', async ({ page }) => {
  await onboardInEnglish(page)
  await expectDocument(page, 'en')
  const toHebrew = button(page, TO_HEBREW)
  await expect(toHebrew.locator('[lang="he"]')).toHaveText(TO_HEBREW)

  await toHebrew.click()
  await expectDocument(page, 'he')
  await expect(page).toHaveURL(/\/$/)
  await expect(button(page, 'התחל אימון')).toBeVisible()
  await expect(link(page, 'היסטוריה')).toBeVisible()
  await expect(link(page, 'תרגילים')).toBeVisible()
  await expect(link(page, 'חשבון')).toBeVisible()
  await expect(page.getByText('כל הגוף לבינוניים', { exact: true })).toBeVisible()
  await expect(page.getByRole('list', { name: 'התרגילים באימון הבא' })).toBeVisible()
  await expect(page.getByText('אין עדיין אימונים. התחל את הראשון.', { exact: true })).toBeVisible()
  await expect(button(page, TO_ENGLISH).locator('[lang="en"]')).toHaveText(TO_ENGLISH)

  await button(page, TO_ENGLISH).click()
  await expectDocument(page, 'en')
  await expect(page).toHaveURL(/\/$/)
  await expect(button(page, 'Start workout')).toBeVisible()
  await expect(page.getByText('Intermediate Full Body', { exact: true })).toBeVisible()
})

test('AC5, AC6: the button is on the onboarding intro and switches it, but not on the placement steps', async ({ page }) => {
  await page.goto('/onboarding')
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await expect(page).toHaveURL(/\/onboarding$/)
  await button(page, 'התחל מבחן התאמה').click()
  await expect(h1(page, 'שכיבות סמיכה')).toBeVisible()
  await expect(button(page, TO_ENGLISH)).toHaveCount(0)
  await expect(button(page, TO_HEBREW)).toHaveCount(0)
})

test('AC5: the button is nowhere else, in either language', async ({ page }) => {
  await onboardInEnglish(page)
  const noButton = async () => {
    await expect(button(page, TO_HEBREW)).toHaveCount(0)
    await expect(button(page, TO_ENGLISH)).toHaveCount(0)
  }
  for (const language of ['en', 'he'] as const) {
    if (language === 'he') {
      await page.goto('/')
      await button(page, TO_HEBREW).click()
      await expectDocument(page, 'he')
      await settle(page)
    }
    for (const path of ['/history', '/exercises', '/account', '/onboarding/result', '/retest']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await noButton()
    }
    // The retest's test steps.
    await button(page, language === 'en' ? 'Start retest' : 'התחל מבחן חוזר').click()
    await expect(h1(page, language === 'en' ? 'Push-ups' : 'שכיבות סמיכה')).toBeVisible()
    await noButton()
    // The player's set and rest screens and the summary.
    await page.goto('/')
    await button(page, language === 'en' ? 'Start workout' : 'התחל אימון').click()
    await expect(page).toHaveURL(/\/workout$/)
    await noButton()
    await button(page, language === 'en' ? 'Log set' : 'רשום סט').click()
    await expect(h1(page, language === 'en' ? 'Rest' : 'מנוחה')).toBeVisible()
    await noButton()
    await button(page, language === 'en' ? 'Skip rest' : 'דלג על המנוחה').click()
    const end = language === 'en' ? 'End workout' : 'סיים אימון'
    await button(page, end).click()
    await dialog(page, language === 'en' ? 'End workout?' : 'לסיים את האימון?').getByRole('button', { name: end }).click()
    await expect(h1(page, language === 'en' ? 'Workout done' : 'האימון הושלם')).toBeVisible()
    await noButton()
    await button(page, language === 'en' ? 'Done' : 'סיום').click()
    await expect(h1(page, 'PlainFit')).toBeVisible()
  }
})

test('AC7, AC21: the choice survives a reload and a restart, offline too', async ({ page, context }) => {
  await onboardInEnglish(page)
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await settle(page)
  await page.reload()
  await expectDocument(page, 'he')
  await expect(button(page, 'התחל אימון')).toBeVisible()

  // Offline: the service worker serves the app; switching still works and sticks.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await context.setOffline(true)
  await button(page, TO_ENGLISH).click()
  await expectDocument(page, 'en')
  await settle(page)
  await page.reload()
  await expectDocument(page, 'en')
  await expect(button(page, 'Start workout')).toBeVisible()

  const restarted = await context.newPage()
  await restarted.goto('/')
  await expectDocument(restarted, 'en')
  await context.setOffline(false)
})

test('AC8: the button is reachable with the keyboard, shows a focus ring and meets the tap size', async ({ page }) => {
  await page.goto('/onboarding')
  const toHebrew = button(page, TO_HEBREW)
  let focused = false
  for (let i = 0; i < 10 && !focused; i++) {
    await page.keyboard.press('Tab')
    focused = await toHebrew.evaluate((el) => el === document.activeElement)
  }
  expect(focused).toBe(true)
  const ring = await toHebrew.evaluate((el) => {
    const style = getComputedStyle(el)
    return { outline: style.outlineStyle, width: parseFloat(style.outlineWidth), shadow: style.boxShadow }
  })
  expect(ring.outline !== 'none' && ring.width > 0 || ring.shadow !== 'none').toBe(true)
  const box = await toHebrew.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44)
  expect(box!.width).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Enter')
  await expectDocument(page, 'he')
})

// ---------------------------------------------------------------------------
// What is translated (AC9-AC14)
// ---------------------------------------------------------------------------

test('AC9, AC10, AC12: the workout player, rest, rating, dialogs and summary in Hebrew', async ({ page }) => {
  await onboardInEnglish(page)
  await button(page, TO_HEBREW).click()
  await expectAllHebrew(page)
  await button(page, 'התחל אימון').click()

  await expect(page).toHaveURL(/\/workout$/)
  await expect(button(page, 'רשום סט')).toBeVisible()
  await expect(button(page, 'קשה מדי / כאב')).toBeVisible()
  await expect(page.getByRole('img', { name: /^איך עושים / })).toBeVisible()
  await expect(page.getByText(/^\d+ (חזרות|שנ׳)( לכל צד)?$/).first()).toBeVisible()
  await expectAllHebrew(page)

  await button(page, 'רשום סט').click()
  await expect(h1(page, 'מנוחה')).toBeVisible()
  await expect(page.getByRole('timer', { name: 'זמן שנותר' })).toContainText(/^\d+ שנ׳$/)
  await expect(page.getByRole('switch', { name: 'צליל' })).toBeVisible()
  await expect(page.getByText(/^הבא בתור: /)).toBeVisible()
  await expectAllHebrew(page)
  await button(page, 'דלג על המנוחה').click()

  await button(page, 'קשה מדי / כאב').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expectAllHebrew(page)
  await page.getByRole('dialog').getByRole('button', { name: 'ביטול' }).click()

  // Finish the first exercise to reach its rating step.
  const rating = h1(page, /^איך הרגיש .*\?$/)
  for (;;) {
    await expect(button(page, 'רשום סט')).toBeVisible()
    await button(page, 'רשום סט').click()
    const rest = h1(page, 'מנוחה')
    await expect(rest.or(rating)).toBeVisible()
    if (await rating.isVisible()) break
    await button(page, 'דלג על המנוחה').click()
  }
  for (const name of ['קל', 'טוב', 'קשה']) await expect(button(page, name)).toBeVisible()
  await expectAllHebrew(page)
  await button(page, 'לתרגיל הבא').click()
  await button(page, 'דלג על המנוחה').click()

  await button(page, 'סיים אימון').click()
  await expect(dialog(page, 'לסיים את האימון?')).toBeVisible()
  await expectAllHebrew(page)
  await dialog(page, 'לסיים את האימון?').getByRole('button', { name: 'סיים אימון' }).click()
  await expect(h1(page, 'האימון הושלם')).toBeVisible()
  await expectAllHebrew(page)
})

test('AC9, AC10, AC11, AC12: a workout logged in English reads in Hebrew in History, and back', async ({ page }) => {
  await onboardInEnglish(page, '2026-12-01T09:00:00Z')
  await quickWorkoutInEnglish(page)
  await goHomeAt(page, '2026-12-03T09:00:00Z')
  await expect(page.getByRole('heading', { level: 2, name: 'Last workout' })).toBeVisible()

  await button(page, TO_HEBREW).click()
  await expect(page.getByRole('heading', { level: 2, name: 'האימון האחרון' })).toBeVisible()
  await expect(page.getByText(/: \d+ (חזרות|שנ׳)( לכל צד)?$/).first()).toBeVisible()
  await expectAllHebrew(page)

  await link(page, 'היסטוריה').click()
  await expect(h1(page, 'היסטוריה')).toBeVisible()
  const workout = page.getByRole('link', { name: /^אימון א׳: .* · 1 בדצמ׳$/ })
  await expect(workout).toBeVisible()
  await expect(page.getByRole('figure', { name: /^התקדמות ב/ }).first()).toBeVisible()
  await expectAllHebrew(page)

  await workout.click()
  await expect(h1(page, /^אימון א׳: /)).toBeVisible()
  await expect(link(page, 'חזרה')).toBeVisible()
  await expect(page.getByText(/\d+ (חזרות|שנ׳)( לכל צד)?/).first()).toBeVisible()
  await expectAllHebrew(page)

  // And the other way round: the same workout in English again.
  await page.goto('/')
  await button(page, TO_ENGLISH).click()
  await expectDocument(page, 'en')
  await link(page, 'History').click()
  await expect(page.getByRole('link', { name: /^Workout A: .* · Dec 1$/ })).toBeVisible()
})

test('AC9, AC10: the Exercises and Account screens in Hebrew', async ({ page }) => {
  await onboardInEnglish(page)
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await settle(page)
  await link(page, 'תרגילים').click()
  await expect(h1(page, 'התרגילים שלך')).toBeVisible()
  await expect(page.getByRole('group', { name: 'דחיקה', exact: true })).toBeVisible()
  await expectAllHebrew(page)

  await page.goto('/account')
  await expect(h1(page, 'חשבון')).toBeVisible()
  await expect(button(page, 'המשך עם Google')).toBeVisible()
  await expect(page.getByLabel('אימייל', { exact: true })).toBeVisible()
  await expect(button(page, 'שלח לי קישור התחברות')).toBeVisible()
  await expectAllHebrew(page)
})

test('AC13: History dates use Hebrew month names, with the year for another year', async ({ page }) => {
  await onboardInEnglish(page, '2025-12-30T09:00:00Z')
  await quickWorkoutInEnglish(page) // 30 Dec 2025
  await goHomeAt(page, '2026-12-01T09:00:00Z')
  await quickWorkoutInEnglish(page) // 1 Dec 2026
  await goHomeAt(page, '2026-12-02T09:00:00Z')

  await page.goto('/history')
  await expect(page.getByRole('link', { name: /· Dec 1$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /· Dec 30, 2025$/ })).toBeVisible()

  await page.goto('/')
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await settle(page)
  await page.goto('/history')
  await expect(page.getByRole('link', { name: /· 1 בדצמ׳$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /· 30 בדצמ׳ 2025$/ })).toBeVisible()
})

test('AC14: the week count and the streak read correctly in Hebrew', async ({ page }) => {
  await onboardInEnglish(page, '2026-12-01T09:00:00Z')
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await settle(page)
  await quickWorkoutInHebrew(page) // Dec 1
  await goHomeAt(page, '2026-12-03T10:00:00Z')
  await quickWorkoutInHebrew(page) // Dec 3
  await expect(page.getByText('2 מתוך 3 השבוע', { exact: true })).toBeVisible()
  await goHomeAt(page, '2026-12-05T10:00:00Z')
  await quickWorkoutInHebrew(page) // Dec 5
  await expect(page.getByText('רצף של שבוע · 3 מתוך 3 השבוע', { exact: true })).toBeVisible()
  for (const day of ['08', '10', '12']) {
    await goHomeAt(page, `2026-12-${day}T10:00:00Z`)
    await quickWorkoutInHebrew(page)
  }
  for (const day of ['15', '17', '19']) {
    await goHomeAt(page, `2026-12-${day}T10:00:00Z`)
    await quickWorkoutInHebrew(page)
  }
  await expect(page.getByText('רצף של 3 שבועות · 3 מתוך 3 השבוע', { exact: true })).toBeVisible()
})

// ---------------------------------------------------------------------------
// Direction and layout (AC18, AC19)
// ---------------------------------------------------------------------------

test('AC18: in Hebrew, Back sits top right with a right arrow and the Stepper buttons swap sides', async ({ page }) => {
  const viewport = page.viewportSize()!
  await page.goto('/onboarding/push-ups')
  const enBack = await link(page, 'Back').boundingBox()
  const enDecrease = await button(page, 'Decrease').boundingBox()
  const enIncrease = await button(page, 'Increase').boundingBox()
  expect(enBack!.x + enBack!.width / 2).toBeLessThan(viewport.width / 2)
  expect(enDecrease!.x).toBeLessThan(enIncrease!.x)

  await page.goto('/onboarding')
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await settle(page)
  await page.goto('/onboarding/push-ups')
  const back = link(page, 'חזרה')
  await expect(back).toContainText('→')
  const heBack = await back.boundingBox()
  const heDecrease = await button(page, 'הפחת').boundingBox()
  const heIncrease = await button(page, 'הוסף').boundingBox()
  expect(heBack!.x + heBack!.width / 2).toBeGreaterThan(viewport.width / 2)
  expect(heBack!.y).toBeLessThan(viewport.height / 4)
  expect(heDecrease!.x).toBeGreaterThan(heIncrease!.x)
  await expect(page.locator('h1')).toHaveCSS('text-align', /^(start|right)$/)
})

test('AC19: drawings and the progress chart are not mirrored in Hebrew', async ({ page }) => {
  await onboardInEnglish(page)
  await quickWorkoutInEnglish(page)
  await button(page, TO_HEBREW).click()
  await expectDocument(page, 'he')
  await settle(page)

  const thumbnail = page.getByRole('list', { name: 'התרגילים באימון הבא' }).locator('svg').first()
  await expect(thumbnail).toBeVisible()
  expect(await thumbnail.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)
  expect(await thumbnail.evaluate((el) => getComputedStyle(el).direction)).toBe('ltr')

  await page.goto('/history')
  const chart = page.getByRole('figure', { name: /^התקדמות ב/ }).first().locator('svg').first()
  await expect(chart).toBeVisible()
  expect(await chart.evaluate((el) => getComputedStyle(el).direction)).toBe('ltr')
  expect(await chart.evaluate((el) => getComputedStyle(el).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)
})

// ---------------------------------------------------------------------------
// Other (AC29)
// ---------------------------------------------------------------------------

test('AC29: the installed app is named PlainFit in both languages', async ({ page, request }) => {
  await page.goto('/onboarding')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = (await (await request.get(href!)).json()) as { name: string; short_name?: string }
  expect(manifest.name).toBe('PlainFit')
  await button(page, TO_HEBREW).click()
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', href!)
})
