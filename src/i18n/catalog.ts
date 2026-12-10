// The catalog with its names, cues and descriptions in the screen's language
// (Hebrew language support spec AC10, AC11). Logic fields are never touched,
// so a localized catalog can go anywhere a catalog goes; pass it where display
// text is built, and the plain catalog to progression and placement.

import { catalog, type Catalog } from '../data/catalog'
import { heCatalog, type CatalogTranslation } from './catalog/he'
import type { Language } from './language'

function translate(source: Catalog, t: CatalogTranslation): Catalog {
  const exercise = (slug: string) => {
    const entry = t.exercises[slug]
    if (!entry) throw new Error(`No translation for exercise ${slug}`)
    return entry
  }
  return {
    ...source,
    exercises: source.exercises.map((e) => {
      const entry = exercise(e.slug)
      return { ...e, name: entry.name, cues: e.cues === null ? null : entry.cues }
    }),
    programs: source.programs.map((p) => {
      const entry = t.programs[p.slug]
      if (!entry) throw new Error(`No translation for program ${p.slug}`)
      return { ...p, name: entry.name, description: p.description === null ? null : entry.description }
    }),
    programDays: source.programDays.map((d) => {
      const name = t.dayNames[d.name]
      if (name === undefined) throw new Error(`No translation for day ${d.name}`)
      return { ...d, name }
    }),
  }
}

let hebrew: Catalog | null = null

/** The bundled catalog for English; a translated copy (built once) for Hebrew. */
export function catalogFor(language: Language, source: Catalog = catalog): Catalog {
  if (language === 'en') return source
  if (source !== catalog) return translate(source, heCatalog)
  hebrew ??= translate(catalog, heCatalog)
  return hebrew
}
