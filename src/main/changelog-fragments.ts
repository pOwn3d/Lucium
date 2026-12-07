// Release notes, one file per change (changelog.d/): two pull requests no longer write at the same place of the changelogs. This file reads
// the fragments and puts them in a changelog at release time. Pure: scripts/changelog-assemble.mjs reads and writes the files.

export type Language = 'en' | 'fr'

/** The headings a changelog uses, in the order a new one is placed. The two lists match by position. */
export const CATEGORIES: Record<Language, readonly string[]> = {
  en: ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security', 'Known limitations'],
  fr: ['Ajouts', 'Changements', 'Dépréciations', 'Suppressions', 'Corrections', 'Sécurité', 'Limites connues']
}

export interface Fragment {
  /** The file name, the same in both languages. */
  name: string
  text: string
}

export interface Entry {
  /** Position in CATEGORIES. */
  category: number
  line: string
}

/**
 * Refuses a file of changelog.d/ that no release would read: only en/<name>.md and fr/<name>.md are fragments, so any other one would be left
 * behind without a word. `paths` are relative to changelog.d/, with « / ». Its README and hidden files are not fragments.
 */
export function refuseMisplaced(paths: readonly string[]): void {
  const misplaced = paths.filter((path) => path !== 'README.md' && !/(^|\/)\./.test(path) && !/^(en|fr)\/[^/]+\.md$/.test(path)).sort()
  if (misplaced.length > 0) throw new Error(`changelog.d: ${misplaced.join(', ')} would not be read: a fragment is changelog.d/en/<name>.md or changelog.d/fr/<name>.md`)
}

/** The lines of a fragment. Anything else than a known heading, a « - » line or a blank line is refused: it would be lost at assembly. */
export function entriesOf(fragment: Fragment, language: Language): Entry[] {
  const where = `changelog.d/${language}/${fragment.name}`
  const entries: Entry[] = []
  let category = -1
  let lines = 0
  const close = (): void => {
    if (category >= 0 && lines === 0) throw new Error(`${where}: "### ${CATEGORIES[language][category]}" has no line`)
  }
  for (const line of fragment.text.split(/\r?\n/).map((one) => one.trimEnd())) {
    if (line === '') continue
    if (line.startsWith('### ')) {
      close()
      category = CATEGORIES[language].indexOf(line.slice(4))
      lines = 0
      if (category < 0) throw new Error(`${where}: "${line}" is not a heading of this changelog (${CATEGORIES[language].join(', ')})`)
    } else if (category >= 0 && /^- \S/.test(line)) {
      entries.push({ category, line })
      lines++
    } else {
      throw new Error(`${where}: "${line}" is neither a heading nor a "- " line under a heading`)
    }
  }
  close()
  if (entries.length === 0) throw new Error(`${where}: holds no line`)
  return entries
}

/** The entries of both languages, in the order of the file names. Refused when a change is not said the same way in both. */
export function readFragments(en: readonly Fragment[], fr: readonly Fragment[]): Record<Language, Entry[]> {
  const byName = (list: readonly Fragment[]): Fragment[] => [...list].sort((a, b) => (a.name < b.name ? -1 : 1))
  const out: Record<Language, Entry[]> = { en: [], fr: [] }
  const french = new Map(fr.map((one) => [one.name, one]))
  for (const english of byName(en)) {
    const translated = french.get(english.name)
    if (!translated) throw new Error(`changelog.d/en/${english.name} has no changelog.d/fr/${english.name}`)
    french.delete(english.name)
    const pair = { en: entriesOf(english, 'en'), fr: entriesOf(translated, 'fr') }
    const shape = (entries: Entry[]): string => entries.map((entry) => entry.category).sort().join()
    if (shape(pair.en) !== shape(pair.fr)) throw new Error(`changelog.d: ${english.name} does not hold the same headings and number of lines in English and in French`)
    out.en.push(...pair.en)
    out.fr.push(...pair.fr)
  }
  const [alone] = french.keys()
  if (alone !== undefined) throw new Error(`changelog.d/fr/${alone} has no changelog.d/en/${alone}`)
  return out
}

/**
 * The changelog with the entries added to the section being prepared: the topmost one when it says « Unreleased », else a new
 * « ## [Unreleased] » above it. No line already there moves or changes: new lines go after those of their heading.
 */
export function assembled(changelog: string, entries: readonly Entry[], language: Language): string {
  if (entries.length === 0) return changelog
  const lines = changelog.split('\n')
  let start = lines.findIndex((line) => line.startsWith('## ['))
  if (start < 0) throw new Error('the changelog has no "## [" section')
  if (!/Unreleased/.test(lines[start]!)) lines.splice(start, 0, '## [Unreleased]', '')
  const sectionEnd = (): number => {
    const next = lines.findIndex((line, at) => at > start && line.startsWith('## ['))
    return next < 0 ? lines.length : next
  }
  /** Inserts a block after the last written line before `end`, with one blank line on each side where a heading needs it. */
  const insert = (end: number, block: string[], apart: boolean): void => {
    let at = end
    while (at > start + 1 && lines[at - 1]!.trim() === '') at--
    const before = apart || lines[at - 1]!.startsWith('#') ? [''] : []
    const after = at < lines.length && lines[at]!.trim() !== '' ? [''] : []
    lines.splice(at, 0, ...before, ...block, ...after)
  }
  CATEGORIES[language].forEach((title, category) => {
    const added = entries.filter((entry) => entry.category === category).map((entry) => entry.line)
    if (added.length === 0) return
    const end = sectionEnd()
    const headings = lines.map((line, at) => ({ line: line.trimEnd(), at })).filter(({ line, at }) => at > start && at < end && line.startsWith('### '))
    const own = headings.findIndex(({ line }) => line === `### ${title}`)
    if (own >= 0) insert(headings[own + 1]?.at ?? end, added, false)
    else {
      const later = headings.find(({ line }) => CATEGORIES[language].indexOf(line.slice(4)) > category)
      insert(later?.at ?? end, [`### ${title}`, '', ...added], true)
    }
  })
  return lines.join('\n')
}
