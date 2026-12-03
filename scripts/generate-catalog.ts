// Regenerates src/data/catalog/catalog.json from supabase/seed.sql.
// Run with `npm run catalog:generate` after changing the seed; the catalog test
// fails `npm run check` if the JSON is out of date.

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseSeed } from '../src/data/catalog/parseSeed.ts'

const root = new URL('..', import.meta.url)
const seedPath = fileURLToPath(new URL('supabase/seed.sql', root))
const outPath = fileURLToPath(new URL('src/data/catalog/catalog.json', root))

const catalog = parseSeed(readFileSync(seedPath, 'utf8'))
writeFileSync(outPath, `${JSON.stringify(catalog, null, 2)}\n`)
process.stdout.write(
  `Wrote ${outPath}: ${catalog.exercises.length} exercises, ${catalog.programs.length} programs, ` +
    `${catalog.programDays.length} days, ${catalog.programSlots.length} slots, ` +
    `${catalog.placementRules.length} placement rules\n`,
)
