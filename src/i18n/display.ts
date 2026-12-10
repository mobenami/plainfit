// What route loaders and actions use to build display text: the catalog,
// formats and messages for the language on screen. App revalidates the open
// route when the language changes, so loader output follows it (Hebrew
// language support plan, "The displayed language").

import type { Catalog } from '../data/catalog'
import type { TextFormats } from '../domain/textFormats'
import { catalogFor } from './catalog'
import { formatsFor } from './formats'
import { getLanguage } from './languageStore'
import { messagesFor, type Messages } from './messages'

export interface DisplayText {
  catalog: Catalog
  formats: TextFormats
  t: Messages
}

export function displayText(): DisplayText {
  const language = getLanguage()
  return { catalog: catalogFor(language), formats: formatsFor(language), t: messagesFor(language) }
}
