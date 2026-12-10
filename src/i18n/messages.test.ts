import { describe, expect, it } from 'vitest'
import { en } from './en'
import { he } from './he'
import { messagesFor } from './messages'

/**
 * Every string a message tree can produce. Functions are called with numbers
 * (0-3) for every argument: a string argument then holds digits, so any Latin
 * letter found comes from the message itself.
 */
function allStrings(value: unknown, path = ''): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }]
  if (typeof value === 'function') {
    return [0, 1, 2, 3].flatMap((n) => {
      const args: unknown[] = Array.from({ length: value.length }, () => n)
      return allStrings(Reflect.apply(value, undefined, args), `${path}(${n})`)
    })
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) => allStrings(child, path ? `${path}.${key}` : key))
  }
  return []
}

/** AC9: the only Latin-script words allowed in Hebrew copy. */
const ALLOWED_LATIN = /PlainFit|English|Google/g

describe('Hebrew messages (Hebrew language support spec AC9)', () => {
  it('contain no Latin letters except PlainFit, English and Google', () => {
    const offenders = allStrings(he)
      .filter(({ path }) => path !== 'language.switchTo.language')
      .filter(({ text }) => /[A-Za-z]/.test(text.replace(ALLOWED_LATIN, '')))
    expect(offenders).toEqual([])
  })

  it('cover every English message (same paths)', () => {
    const paths = (tree: unknown) => allStrings(tree).map((s) => s.path)
    expect(paths(he)).toEqual(paths(en))
  })
})

describe('the spec UI contract strings, verbatim (Hebrew language support spec)', () => {
  it.each([
    [en.home.startWorkout, 'Start workout', he.home.startWorkout, 'התחל אימון'],
    [en.common.resumeWorkout, 'Resume workout', he.common.resumeWorkout, 'המשך אימון'],
    [en.home.history, 'History', he.home.history, 'היסטוריה'],
    [en.home.exercises, 'Exercises', he.home.exercises, 'תרגילים'],
    [en.home.account, 'Account', he.home.account, 'חשבון'],
    [en.home.lastWorkout, 'Last workout', he.home.lastWorkout, 'האימון האחרון'],
    [en.common.noWorkoutsYet, 'No workouts yet. Start your first one.', he.common.noWorkoutsYet, 'אין עדיין אימונים. התחל את הראשון.'],
    [en.home.nextWorkoutExercises, 'Next workout exercises', he.home.nextWorkoutExercises, 'התרגילים באימון הבא'],
    [en.home.newTag, 'New', he.home.newTag, 'חדש'],
    [en.intro.tagline, 'Bodyweight workouts at home.', he.intro.tagline, 'אימוני משקל גוף בבית.'],
    [en.intro.start, 'Start placement test', he.intro.start, 'התחל מבחן התאמה'],
    [en.intro.chooseTypes, 'Choose exercise types', he.intro.chooseTypes, 'בחר סוגי תרגילים'],
    [en.intro.signIn, 'Already have an account? Sign in', he.intro.signIn, 'כבר יש לך חשבון? התחבר'],
    [en.common.back, 'Back', he.common.back, 'חזרה'],
    [en.workout.logSet, 'Log set', he.workout.logSet, 'רשום סט'],
    [en.workout.sound, 'Sound', he.workout.sound, 'צליל'],
    [en.workout.tooHard, 'Too hard / pain', he.workout.tooHard, 'קשה מדי / כאב'],
    [en.ratings.easy, 'Easy', he.ratings.easy, 'קל'],
    [en.ratings.good, 'Good', he.ratings.good, 'טוב'],
    [en.ratings.hard, 'Hard', he.ratings.hard, 'קשה'],
    [en.common.decrease, 'Decrease', he.common.decrease, 'הפחת'],
    [en.common.increase, 'Increase', he.common.increase, 'הוסף'],
    [en.common.timeLeft, 'Time left', he.common.timeLeft, 'זמן שנותר'],
    [en.common.timeHeld, 'Time held', he.common.timeHeld, 'זמן החזקה'],
    [en.language.switchTo.label, 'עברית', he.language.switchTo.label, 'English'],
    [en.language.saveFailed, "Couldn't save your language on this device.", he.language.saveFailed, 'לא הצלחנו לשמור את השפה במכשיר הזה.'],
  ])('%s / %s', (english, expectedEnglish, hebrew, expectedHebrew) => {
    expect(english).toBe(expectedEnglish)
    expect(hebrew).toBe(expectedHebrew)
  })

  // Pull-up bar spec UI contract.
  it.each([
    [en.exerciseTypesScreen.equipmentHeading, 'Equipment', he.exerciseTypesScreen.equipmentHeading, 'ציוד'],
    [en.exerciseTypesScreen.equipmentLine, 'Check what you have at home.', he.exerciseTypesScreen.equipmentLine, 'סמן מה יש לך בבית.'],
    [en.equipment.pull_up_bar, 'Pull-up bar', he.equipment.pull_up_bar, 'מוט מתח'],
  ])('pull-up bar: %s / %s', (english, expectedEnglish, hebrew, expectedHebrew) => {
    expect(english).toBe(expectedEnglish)
    expect(hebrew).toBe(expectedHebrew)
  })

  it('the language button switches to the other language', () => {
    expect(en.language.switchTo.language).toBe('he')
    expect(he.language.switchTo.language).toBe('en')
  })
})

describe('counts and plurals (AC14)', () => {
  it.each([
    [1, '1-week streak · ', 'רצף של שבוע · '],
    [3, '3-week streak · ', 'רצף של 3 שבועות · '],
  ])('streak(%i)', (weeks, english, hebrew) => {
    expect(en.home.streak(weeks)).toBe(english)
    expect(he.home.streak(weeks)).toBe(hebrew)
  })

  it('this week', () => {
    expect(en.home.thisWeek(2, 3)).toBe('2 of 3 this week')
    expect(he.home.thisWeek(2, 3)).toBe('2 מתוך 3 השבוע')
  })

  it.each([
    [1, 'A quick test', 'מבחן קצר אחד'],
    [2, 'Two quick tests', 'שני מבחנים קצרים'],
    [3, 'Three quick tests', 'שלושה מבחנים קצרים'],
  ])('retestPrompt(%i)', (tests, english, hebrew) => {
    expect(en.home.retestPrompt(tests)).toMatch(new RegExp(`^${english}`))
    expect(he.home.retestPrompt(tests)).toMatch(new RegExp(`^${hebrew}`))
  })
})

describe('messagesFor', () => {
  it('returns each language its own messages', () => {
    expect(messagesFor('en')).toBe(en)
    expect(messagesFor('he')).toBe(he)
  })
})
