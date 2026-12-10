import { en, type Messages } from './en'
import { he } from './he'
import type { Language } from './language'

export type { Messages }

export function messagesFor(language: Language): Messages {
  return language === 'he' ? he : en
}
