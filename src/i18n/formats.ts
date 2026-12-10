// The domain's TextFormats per language (Hebrew language support spec AC12,
// AC13): units, day codes and labels, workout dates and the retest test list.

import { orderSteps } from '../domain/exerciseTypes'
import type { TextFormats } from '../domain/textFormats'
import type { Language } from './language'
import { messagesFor } from './messages'

/** Day codes shown in Hebrew letters, so no Latin letter appears (AC9). Stored data keeps A and B. */
const HEBREW_DAY_CODES: Record<string, string> = { A: 'א׳', B: 'ב׳' }

function workoutDate(locale: string, date: Date, now: Date): string {
  const sameYear = date.getFullYear() === now.getFullYear()
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date)
}

const english: TextFormats = {
  unit(measure, perSide) {
    const unit = measure === 'reps' ? 'reps' : 's'
    return perSide ? `${unit} each side` : unit
  },
  dayCode: (code) => code,
  workoutLabel: (dayCode, dayName) => `Workout ${dayCode}: ${dayName}`,
  workoutDate: (date, now) => workoutDate('en-US', date, now),
  testList(steps) {
    const phrases = orderSteps(steps).map((s) => messagesFor('en').placement.testPhrases[s])
    if (phrases.length <= 1) return phrases.join('')
    return `${phrases.slice(0, -1).join(', ')} and ${phrases.at(-1)}`
  },
}

const hebrew: TextFormats = {
  unit(measure, perSide) {
    const unit = measure === 'reps' ? 'חזרות' : 'שנ׳'
    return perSide ? `${unit} לכל צד` : unit
  },
  dayCode: (code) => HEBREW_DAY_CODES[code] ?? code,
  workoutLabel: (dayCode, dayName) => `אימון ${HEBREW_DAY_CODES[dayCode] ?? dayCode}: ${dayName}`,
  workoutDate: (date, now) => workoutDate('he-IL', date, now),
  testList(steps) {
    const phrases = orderSteps(steps).map((s) => messagesFor('he').placement.testPhrases[s])
    if (phrases.length <= 1) return phrases.join('')
    // Hebrew prefixes "and" (ו) to the last item, with no comma before it.
    return `${phrases.slice(0, -1).join(', ')} ו${phrases.at(-1)}`
  },
}

export function formatsFor(language: Language): TextFormats {
  return language === 'he' ? hebrew : english
}
