// The appearance as a whole (« Mon Lucium »): the look a ready style writes (scheme, accent, side), the state « Annuler » goes back to (the look and
// the theme of every space), and the file that carries an appearance from one computer to another. Pure.
//
// The file is JSON and holds appearance only: no tab, no profile, no privacy setting, no path, no CSS, no code. A space is named, and its theme is a
// theme code (theme-code.ts), read by the strict parser of codes. Reading is closed: a field that is not expected refuses the whole file, and says
// which one.

import { cleanAccent, DEFAULT_ACCENT, isAccentId, type AccentId } from './accent'
import { t } from './i18n'
import { cleanDensity, cleanShape, DENSITY_DEFAULT, SHAPE_DEFAULT, type Density, type Shape } from './density'
import type { Settings } from './model'
import { cleanTheme, withColorAt, type SpaceTheme } from './theme'
import { encodeThemeCode, parseThemeCode, THEME_CODE_MAX_LENGTH } from './theme-code'
import { AA_TEXT } from './contrast'
import type { Scheme } from './design-tokens'
import { spaceReadability, type SpaceReading } from './theme-roles'

// ---------- the look and the ready styles ----------

export interface Look {
  interfaceAppearance: Settings['interfaceAppearance']
  accentColor: AccentId
  sidebarRight: boolean
  density: Density
  shape: Shape
}

export const lookOf = (settings: Look): Look => ({ interfaceAppearance: settings.interfaceAppearance, accentColor: settings.accentColor, sidebarRight: settings.sidebarRight, density: settings.density, shape: settings.shape })

export const sameLook = (a: Look, b: Look): boolean => a.interfaceAppearance === b.interfaceAppearance && a.accentColor === b.accentColor && a.sidebarRight === b.sidebarRight && a.density === b.density && a.shape === b.shape

const isScheme = (value: unknown): value is Look['interfaceAppearance'] => value === 'auto' || value === 'light' || value === 'dark'

/** A look read from a saved state: complete and valid, or null (no style was kept). */
export function cleanSavedLook(raw: unknown): Look | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const { interfaceAppearance, accentColor, sidebarRight, density, shape } = raw as Record<string, unknown>
  if (!isScheme(interfaceAppearance) || !isAccentId(accentColor) || typeof sidebarRight !== 'boolean') return null
  // A style kept before the two settings has neither: it is the default ones.
  return { interfaceAppearance, accentColor: cleanAccent(accentColor), sidebarRight, density: cleanDensity(density), shape: cleanShape(shape) }
}

export type StyleId = 'default' | 'reading' | 'night' | 'right'

/** What a ready style sets, and all its note announces (`styles.note`): the density and the shape stay the person's. */
export type ReadyLook = Pick<Look, 'interfaceAppearance' | 'accentColor' | 'sidebarRight'>

/** The look on screen once a ready style is applied to it. */
export const readyLook = (style: ReadyLook, current: Look): Look => ({ ...current, ...style })

export const READY_STYLES: ReadonlyArray<{ id: StyleId; name: () => string; look: ReadyLook }> = [
  { id: 'default', name: () => t('styles.default'), look: { interfaceAppearance: 'auto', accentColor: DEFAULT_ACCENT, sidebarRight: false } },
  { id: 'reading', name: () => t('styles.reading'), look: { interfaceAppearance: 'light', accentColor: 'teal', sidebarRight: false } },
  { id: 'night', name: () => t('styles.night'), look: { interfaceAppearance: 'dark', accentColor: DEFAULT_ACCENT, sidebarRight: false } },
  { id: 'right', name: () => t('styles.right'), look: { interfaceAppearance: 'auto', accentColor: 'blue', sidebarRight: true } }
]

// ---------- what « Annuler » goes back to ----------

export interface AppearanceState {
  look: Look
  themes: Array<{ id: string; theme: SpaceTheme }>
}

interface AppearanceSource {
  settings: Look
  spaces: ReadonlyArray<{ id: string; theme: SpaceTheme }>
}

/** The look, and the theme of every space named (none by default: a ready style leaves the themes alone). */
export const appearanceOf = (state: AppearanceSource, spaceIds: readonly string[] = []): AppearanceState => ({
  look: lookOf(state.settings),
  themes: state.spaces.filter((space) => spaceIds.includes(space.id)).map((space) => ({ id: space.id, theme: space.theme }))
})

/** Whether the appearance is still the one applied: « Revenir à l'apparence d'avant » stays until the next change. A space gone does not count. */
export function stillApplied(state: AppearanceSource, applied: AppearanceState): boolean {
  if (!sameLook(state.settings, applied.look)) return false
  return applied.themes.every(({ id, theme }) => {
    const space = state.spaces.find((candidate) => candidate.id === id)
    return !space || encodeThemeCode(space.theme) === encodeThemeCode(theme)
  })
}

/**
 * What « Annuler » writes back: of the change, only what still holds the value it wrote. A colour or a theme chosen since is the person's, and stays.
 */
export function undoOf(state: AppearanceSource, before: AppearanceState, after: AppearanceState): { look: Partial<Look>; themes: AppearanceState['themes'] } {
  const now = lookOf(state.settings)
  const look = Object.fromEntries((Object.keys(before.look) as Array<keyof Look>).filter((key) => now[key] === after.look[key]).map((key) => [key, before.look[key]])) as Partial<Look>
  const themes = before.themes.filter(({ id }) => {
    const space = state.spaces.find((candidate) => candidate.id === id)
    const written = after.themes.find((entry) => entry.id === id)
    return !!space && !!written && encodeThemeCode(space.theme) === encodeThemeCode(written.theme)
  })
  return { look, themes }
}

/**
 * What « Revenir à l'apparence d'avant » keeps after one more change: while the last change still holds, the state before the first one stays the way
 * back (three styles tried in a row go back to what the person had), with the themes the later changes touched added to it.
 */
export function chainApplied(previous: { before: AppearanceState; after: AppearanceState } | null, state: AppearanceSource, before: AppearanceState, after: AppearanceState): { before: AppearanceState; after: AppearanceState } {
  if (!previous || !stillApplied(state, previous.after)) return { before, after }
  const merged = (first: AppearanceState['themes'], then: AppearanceState['themes']): AppearanceState['themes'] => [...first, ...then.filter((entry) => !first.some((kept) => kept.id === entry.id))]
  return {
    before: { look: previous.before.look, themes: merged(previous.before.themes, before.themes) },
    after: { look: after.look, themes: merged(after.themes, previous.after.themes) }
  }
}

// ---------- the file ----------

export const APPEARANCE_FORMAT = 'lucium-appearance'
export const APPEARANCE_VERSION = 1
export const APPEARANCE_EXTENSION = 'lucium-apparence'
export const APPEARANCE_FILE_MAX_BYTES = 64 * 1024
export const APPEARANCE_SPACES_MAX = 100
export const APPEARANCE_NAME_MAX = 200

export interface AppearanceFile {
  look: Look
  spaces: Array<{ name: string; theme: SpaceTheme }>
}

export type AppearanceRefusal =
  | { reason: 'too-large' | 'not-json' | 'not-appearance' | 'unknown-version' }
  /** A field the format does not have, by its path. */
  | { reason: 'unknown-field'; field: string }
  /** A field that is missing or whose value is not one the format accepts. */
  | { reason: 'bad-value'; field: string }

export type AppearanceParse = { ok: true; file: AppearanceFile } | ({ ok: false } & AppearanceRefusal)

/** The text of the file for what is on screen. Media backgrounds (pictures and videos) stay on this computer. */
export function appearanceFileText(look: Look, spaces: ReadonlyArray<{ name: string; theme: SpaceTheme }>): string {
  return `${JSON.stringify(
    {
      format: APPEARANCE_FORMAT,
      version: APPEARANCE_VERSION,
      appearance: look.interfaceAppearance,
      accent: look.accentColor,
      sidebar: look.sidebarRight ? 'right' : 'left',
      // Written only when not the default: an earlier Lucium refuses a field it does not know, and still reads every other file.
      ...(look.density === DENSITY_DEFAULT ? {} : { density: look.density }),
      ...(look.shape === SHAPE_DEFAULT ? {} : { shape: look.shape }),
      spaces: spaces.slice(0, APPEARANCE_SPACES_MAX).map((space) => ({ name: space.name.slice(0, APPEARANCE_NAME_MAX), theme: encodeThemeCode(space.theme) }))
    },
    null,
    2
  )}\n`
}

const TOP_FIELDS = ['format', 'version', 'appearance', 'accent', 'sidebar', 'density', 'shape', 'spaces']
const SPACE_FIELDS = ['name', 'theme']

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
/** The name of a field as it is said back: short, and without the characters that would break a sentence. */
const shown = (field: string): string => field.replace(/\p{Cc}/gu, '').slice(0, 60)
const extraField = (value: Record<string, unknown>, known: readonly string[]): string | undefined => Object.keys(value).find((key) => !known.includes(key))

/** Reads the text of an appearance file. Bounded before it is parsed; nothing of it reaches the state but values checked one by one. */
export function parseAppearanceFile(input: unknown): AppearanceParse {
  if (typeof input !== 'string') return { ok: false, reason: 'not-json' }
  if (input.length > APPEARANCE_FILE_MAX_BYTES || new TextEncoder().encode(input).length > APPEARANCE_FILE_MAX_BYTES) return { ok: false, reason: 'too-large' }
  let value: unknown
  try {
    value = JSON.parse(input.replace(/^﻿/, ''))
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  if (!isObject(value) || value['format'] !== APPEARANCE_FORMAT) return { ok: false, reason: 'not-appearance' }
  if (value['version'] !== APPEARANCE_VERSION) return { ok: false, reason: 'unknown-version' }
  const extra = extraField(value, TOP_FIELDS)
  if (extra !== undefined) return { ok: false, reason: 'unknown-field', field: shown(extra) }
  const { appearance, accent, sidebar, spaces } = value
  const { density = DENSITY_DEFAULT, shape = SHAPE_DEFAULT } = value
  if (!isScheme(appearance)) return { ok: false, reason: 'bad-value', field: 'appearance' }
  if (!isAccentId(accent)) return { ok: false, reason: 'bad-value', field: 'accent' }
  if (sidebar !== 'left' && sidebar !== 'right') return { ok: false, reason: 'bad-value', field: 'sidebar' }
  if (density !== cleanDensity(density)) return { ok: false, reason: 'bad-value', field: 'density' }
  if (shape !== cleanShape(shape)) return { ok: false, reason: 'bad-value', field: 'shape' }
  if (!Array.isArray(spaces) || spaces.length > APPEARANCE_SPACES_MAX) return { ok: false, reason: 'bad-value', field: 'spaces' }
  const read: AppearanceFile['spaces'] = []
  for (const [index, space] of spaces.entries()) {
    const at = `spaces[${index}]`
    if (!isObject(space)) return { ok: false, reason: 'bad-value', field: at }
    const unknown = extraField(space, SPACE_FIELDS)
    if (unknown !== undefined) return { ok: false, reason: 'unknown-field', field: `${at}.${shown(unknown)}` }
    const { name, theme } = space
    if (typeof name !== 'string' || name.length === 0 || name.length > APPEARANCE_NAME_MAX) return { ok: false, reason: 'bad-value', field: `${at}.name` }
    const code = typeof theme === 'string' && theme.length <= THEME_CODE_MAX_LENGTH ? parseThemeCode(theme) : null
    if (!code?.ok || code.kind !== 'theme') return { ok: false, reason: 'bad-value', field: `${at}.theme` }
    read.push({ name, theme: code.theme })
  }
  return { ok: true, file: { look: { interfaceAppearance: appearance, accentColor: accent, sidebarRight: sidebar === 'right', density: cleanDensity(density), shape: cleanShape(shape) }, spaces: read } }
}

export function appearanceRefusalMessage(refusal: AppearanceRefusal): string {
  switch (refusal.reason) {
    case 'too-large':
      return t('appearance-file.too-large', { max: APPEARANCE_FILE_MAX_BYTES / 1024 })
    case 'not-json':
    case 'not-appearance':
      return t('appearance-file.not-appearance')
    case 'unknown-version':
      return t('appearance-file.unknown-version')
    case 'unknown-field':
      return t('appearance-file.unknown-field', { field: refusal.field })
    case 'bad-value':
      return t('appearance-file.bad-value', { field: refusal.field })
  }
}

// ---------- what an import would change ----------

export interface SpaceChange {
  id: string
  name: string
  before: SpaceTheme
  after: SpaceTheme
  /** Whether the colour of the new theme reads. A theme already in place is not the import's business: it is said to read. */
  readable: SpaceReading
}

export interface ImportPlan {
  look: { before: Look; after: Look }
  spaces: SpaceChange[]
  /** Named in the file, with no space of that name here: left out, and said. */
  missing: string[]
  /** Spaces of the file that are locked here: they keep their theme (shared/lock.ts), and it is said. */
  locked: string[]
}

/**
 * A space of the file goes to the space of the same name, the k-th of a name to the k-th of that name. `system` is the system's own scheme: with a file
 * that leaves Lucium on « auto », an « auto » theme is corrected for that one.
 */
export function importPlan(state: Pick<AppearanceSource, 'settings'> & { spaces: ReadonlyArray<{ id: string; name: string; theme: SpaceTheme }> }, file: AppearanceFile, lockedSpaces: readonly string[] = [], system: Scheme = 'light'): ImportPlan {
  const applied = file.look.interfaceAppearance === 'auto' ? system : file.look.interfaceAppearance
  const taken = new Set<string>()
  const spaces: SpaceChange[] = []
  const missing: string[] = []
  const locked: string[] = []
  for (const entry of file.spaces) {
    const space = state.spaces.find((candidate) => !taken.has(candidate.id) && candidate.name.slice(0, APPEARANCE_NAME_MAX) === entry.name)
    if (!space) {
      missing.push(entry.name)
      continue
    }
    taken.add(space.id)
    if (lockedSpaces.includes(space.id)) {
      locked.push(space.name)
      continue
    }
    spaces.push({ id: space.id, name: space.name, before: space.theme, after: entry.theme, readable: encodeThemeCode(space.theme) === encodeThemeCode(entry.theme) ? { ok: true, ratio: AA_TEXT, failing: [], fixed: null } : spaceReadability(entry.theme, applied) })
  }
  return { look: { before: lookOf(state.settings), after: file.look }, spaces, missing, locked }
}

/** The theme with the colour that reads (and, for an « auto » one, on the scheme it reads in), when « Corriger à l'import » is chosen and it did not. */
export function correctedTheme(change: SpaceChange): SpaceTheme {
  if (change.readable.fixed === null) return change.after
  const patch = withColorAt(change.after, 0, change.readable.fixed)
  return patch ? cleanTheme({ ...change.after, ...patch, appearance: change.readable.pin ?? change.after.appearance }, change.after) : change.after
}
