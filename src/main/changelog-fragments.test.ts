import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { newsPointOf } from '../shared/whats-new'
import { assembled, entriesOf, readFragments, type Fragment } from './changelog-fragments'

const root = fileURLToPath(new URL('../../', import.meta.url))
const one = (name: string, text: string): Fragment => ({ name, text })
const FIXED = '### Fixed\n\n- **B**: b.\n'
const CORRIGE = '### Corrections\n\n- **B** : b.\n'

const LOG = '# Changelog\n\nIntro.\n\n## [Unreleased]\n\n### Changed\n\n- **Old change**: kept.\n\n### Fixed\n\n- **Old fix**: kept.\n\n## [1.0.0] - 2026-11-01\n\n### Fixed\n\n- **Released**: untouched.\n'

describe('assembling the fragments', () => {
  it('adds each line under its heading, after the lines already there, and places a missing heading in order', () => {
    const { en } = readFragments(
      [one('b.md', FIXED), one('a.md', '### Security\n\n- **S**: s.\n\n### Added\n\n- **A**: a.\n')],
      [one('b.md', CORRIGE), one('a.md', '### Sécurité\n\n- **S** : s.\n\n### Ajouts\n\n- **A** : a.\n')]
    )
    expect(assembled(LOG, en, 'en')).toBe(
      '# Changelog\n\nIntro.\n\n## [Unreleased]\n\n### Added\n\n- **A**: a.\n\n### Changed\n\n- **Old change**: kept.\n\n### Fixed\n\n- **Old fix**: kept.\n- **B**: b.\n\n### Security\n\n- **S**: s.\n\n## [1.0.0] - 2026-11-01\n\n### Fixed\n\n- **Released**: untouched.\n'
    )
  })

  it('opens [Unreleased] above a released version, and leaves that version as it was', () => {
    const released = '# Changelog\n\n## [1.0.0] - 2026-11-01\n\n- **Released**: untouched.\n'
    expect(assembled(released, entriesOf(one('b.md', FIXED), 'en'), 'en')).toBe(
      '# Changelog\n\n## [Unreleased]\n\n### Fixed\n\n- **B**: b.\n\n## [1.0.0] - 2026-11-01\n\n- **Released**: untouched.\n'
    )
  })

  it('writes in the section of a version being prepared', () => {
    const prepared = '## [1.1.0] - Unreleased\n\n### Fixed\n\n- **Old**: kept.\n'
    expect(assembled(prepared, entriesOf(one('b.md', FIXED), 'en'), 'en')).toBe('## [1.1.0] - Unreleased\n\n### Fixed\n\n- **Old**: kept.\n- **B**: b.\n')
  })

  it('changes nothing without a fragment, and refuses a changelog with no section', () => {
    expect(assembled(LOG, [], 'en')).toBe(LOG)
    expect(() => assembled('# Changelog\n', entriesOf(one('b.md', FIXED), 'en'), 'en')).toThrow(/no "## \[" section/)
  })

  it.each([
    ['an unknown heading', '### Fixes\n\n- **B**: b.\n', /not a heading/],
    ['a line without heading', '- **B**: b.\n', /neither a heading/],
    ['a wrapped line, which would be lost', '### Fixed\n\n- **B**: b\n  and c.\n', /neither a heading/],
    ['a heading without line', '### Added\n\n### Fixed\n\n- **B**: b.\n', /has no line/],
    ['an empty file', '\n', /holds no line/]
  ])('refuses %s', (_, text, message) => {
    expect(() => entriesOf(one('x.md', text), 'en')).toThrow(message)
  })

  it('refuses a change said in one language only, or not the same way in both', () => {
    expect(() => readFragments([one('x.md', FIXED)], [])).toThrow(/has no changelog\.d\/fr\/x\.md/)
    expect(() => readFragments([], [one('x.md', CORRIGE)])).toThrow(/has no changelog\.d\/en\/x\.md/)
    expect(() => readFragments([one('x.md', FIXED)], [one('x.md', '### Ajouts\n\n- **B** : b.\n')])).toThrow(/same headings/)
  })
})

describe('the script of the release', () => {
  /** A copy of the script and its module in a temporary folder: the script reads and writes beside itself. */
  const repository = (french: string | null): { at: (path: string) => string; run: (...args: string[]) => { status: number | null; stderr: string } } => {
    const at = (path: string): string => join(folder, path)
    const folder = mkdtempSync(join(tmpdir(), 'lucium-changelog-'))
    for (const file of ['scripts/changelog-assemble.mjs', 'src/main/changelog-fragments.ts']) {
      mkdirSync(dirname(at(file)), { recursive: true })
      copyFileSync(join(root, file), at(file))
    }
    for (const language of ['en', 'fr']) mkdirSync(at(`changelog.d/${language}`), { recursive: true })
    writeFileSync(at('CHANGELOG.md'), LOG)
    writeFileSync(at('CHANGELOG.fr.md'), '## [Unreleased]\n')
    writeFileSync(at('changelog.d/en/x.md'), FIXED)
    if (french !== null) writeFileSync(at('changelog.d/fr/x.md'), french)
    return { at, run: (...args) => spawnSync(process.execPath, [at('scripts/changelog-assemble.mjs'), ...args], { encoding: 'utf8' }) }
  }

  it('writes both changelogs then removes the files; a dry run changes nothing', () => {
    const { at, run } = repository(CORRIGE)
    expect(run('--dry-run').status).toBe(0)
    expect(readFileSync(at('CHANGELOG.md'), 'utf8')).toBe(LOG)
    expect(existsSync(at('changelog.d/en/x.md'))).toBe(true)
    expect(run().status).toBe(0)
    expect(readFileSync(at('CHANGELOG.md'), 'utf8')).toContain('- **Old fix**: kept.\n- **B**: b.\n')
    expect(readFileSync(at('CHANGELOG.fr.md'), 'utf8')).toBe('## [Unreleased]\n\n### Corrections\n\n- **B** : b.\n')
    expect(existsSync(at('changelog.d/en/x.md')) || existsSync(at('changelog.d/fr/x.md'))).toBe(false)
  })

  it.each(['x.md', 'de/x.md', 'en/sub/x.md', 'en/x.txt'])('refuses a file that no release would read: changelog.d/%s', (path) => {
    const { at, run } = repository(CORRIGE)
    mkdirSync(dirname(at(`changelog.d/${path}`)), { recursive: true })
    writeFileSync(at(`changelog.d/${path}`), FIXED)
    const result = run()
    expect(result.status).toBe(1)
    expect(result.stderr).toContain(`changelog.d: ${path} would not be read`)
    expect(readFileSync(at('CHANGELOG.md'), 'utf8')).toBe(LOG)
    expect(existsSync(at('changelog.d/en/x.md'))).toBe(true)
  })

  it('refuses a misplaced file when it is the only one, and lets the README and hidden files be', () => {
    const { at, run } = repository(CORRIGE)
    writeFileSync(at('changelog.d/README.md'), 'rules')
    writeFileSync(at('changelog.d/.DS_Store'), '')
    writeFileSync(at('changelog.d/en/.gitkeep'), '')
    expect(run().status).toBe(0)
    writeFileSync(at('changelog.d/x.md'), FIXED)
    expect(run().status).toBe(1)
  })

  it('writes and removes nothing when a fragment is wrong, and says why', () => {
    const { at, run } = repository(null)
    const result = run()
    expect(result.status).toBe(1)
    expect(result.stderr).toMatch(/has no changelog\.d\/fr\/x\.md/)
    expect(readFileSync(at('CHANGELOG.md'), 'utf8')).toBe(LOG)
    expect(existsSync(at('changelog.d/en/x.md'))).toBe(true)
  })
})

describe('the fragments of the repository', () => {
  const fragmentsOf = (language: string): Fragment[] => {
    const folder = join(root, 'changelog.d', language)
    // Git keeps no empty folder: after a release there may be none.
    if (!existsSync(folder)) return []
    return readdirSync(folder).filter((name) => !name.startsWith('.')).map((name) => one(name, readFileSync(join(folder, name), 'utf8')))
  }

  it('are all where a release reads them', () => {
    // The real script on the real repository: a dry run writes nothing.
    const result = spawnSync(process.execPath, [join(root, 'scripts/changelog-assemble.mjs'), '--dry-run'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
  })

  it('are read, in both languages, and each line shows whole in the « Nouveautés » sheet', () => {
    const entries = readFragments(fragmentsOf('en'), fragmentsOf('fr'))
    const cut = [...entries.en, ...entries.fr].filter(({ line }) => {
      const point = newsPointOf(line)
      return !point || point.title.endsWith('…') || point.text.endsWith('…')
    })
    expect(cut).toEqual([])
  })

  it('go into the changelogs of the repository', () => {
    const entries = readFragments(fragmentsOf('en'), fragmentsOf('fr'))
    for (const [file, language] of [['CHANGELOG.md', 'en'], ['CHANGELOG.fr.md', 'fr']] as const) {
      expect(() => assembled(readFileSync(join(root, file), 'utf8'), entries[language], language)).not.toThrow()
    }
  })
})
