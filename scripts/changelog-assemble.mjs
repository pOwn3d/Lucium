// Adds the release notes of changelog.d/ to CHANGELOG.md and CHANGELOG.fr.md, then removes the files read (step 3 of a release,
// docs/community/release-process.md). Every fragment is checked before anything is written.
//
//   node scripts/changelog-assemble.mjs [--dry-run]     --dry-run prints both changelogs and changes no file
//
// Exit code: 0 done (or nothing to add), 1 a fragment is wrong, 2 the arguments are wrong.
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

process.removeAllListeners('warning')
process.on('warning', (warning) => {
  if (/** @type {NodeJS.ErrnoException} */ (warning).code !== 'MODULE_TYPELESS_PACKAGE_JSON') console.error(`${warning.name}: ${warning.message}`)
})
const { assembled, readFragments, refuseMisplaced } = await import('../src/main/changelog-fragments.ts')

const args = process.argv.slice(2)
if (args.some((arg) => arg !== '--dry-run')) {
  console.error('usage: node scripts/changelog-assemble.mjs [--dry-run]')
  process.exit(2)
}
const dryRun = args.includes('--dry-run')
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const base = join(root, 'changelog.d')
const folder = (language) => join(base, language)
const everyFile = () =>
  existsSync(base)
    ? readdirSync(base, { recursive: true, withFileTypes: true })
        .filter((entry) => !entry.isDirectory())
        .map((entry) => relative(base, join(entry.parentPath, entry.name)).split(sep).join('/'))
    : []
const fragmentsOf = (language) =>
  existsSync(folder(language))
    ? readdirSync(folder(language))
        .filter((name) => !name.startsWith('.'))
        .map((name) => ({ name, text: readFileSync(join(folder(language), name), 'utf8') }))
    : []

try {
  refuseMisplaced(everyFile())
  const fragments = { en: fragmentsOf('en'), fr: fragmentsOf('fr') }
  const entries = readFragments(fragments.en, fragments.fr)
  if (fragments.en.length === 0) {
    console.log('changelog.d holds no fragment: the changelogs are unchanged')
    process.exit(0)
  }
  const targets = /** @type {const} */ ([
    ['CHANGELOG.md', 'en'],
    ['CHANGELOG.fr.md', 'fr']
  ])
  const written = targets.map(([file, language]) => ({ file, text: assembled(readFileSync(join(root, file), 'utf8'), entries[language], language) }))
  for (const { file, text } of written) {
    if (dryRun) console.log(`--- ${file}\n${text}`)
    else writeFileSync(join(root, file), text)
  }
  if (!dryRun) {
    for (const language of ['en', 'fr']) for (const { name } of fragments[language]) unlinkSync(join(folder(language), name))
    console.log(`${fragments.en.length} change(s) added to CHANGELOG.md and CHANGELOG.fr.md, and their files removed`)
  }
} catch (error) {
  console.error(error.message)
  process.exit(1)
}
