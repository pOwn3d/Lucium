// The reading themes of the reader mode (board LT01): the five of Lucium, those the person makes, and which one each profile reads with.
// Pure: what is kept in the settings and what comes from the page of the reader both go through the checks of this file.

/** The themes of Lucium. Their ids are those the reader always used (`night` is « Sombre », `contrast` is « Nuit »); none can be changed. */
export const READER_BUILTIN_IDS = ['light', 'sepia', 'gray', 'night', 'contrast'] as const
export type ReaderBuiltinId = (typeof READER_BUILTIN_IDS)[number]

export const READER_BUILTIN_COLOURS: Record<ReaderBuiltinId, { bg: string; fg: string; link: string }> = {
  light: { bg: '#FFFFFF', fg: '#1D1D1F', link: '#0A58C9' },
  sepia: { bg: '#F6EEDC', fg: '#3B2F22', link: '#8A4B08' },
  gray: { bg: '#E9E9EC', fg: '#222226', link: '#0B4FB0' },
  night: { bg: '#1E1F24', fg: '#E6E6EA', link: '#6AA7FF' },
  contrast: { bg: '#000000', fg: '#C9C9CE', link: '#8FD8FF' }
}

export const READER_THEME_FONTS = ['serif', 'sans', 'mono'] as const
export const READER_THEME_WIDTHS = ['narrow', 'normal', 'wide'] as const
export const READER_THEMES_MAX = 12
export const READER_THEME_NAME_MAX = 40
export const READER_THEME_SIZE_MIN = 12
export const READER_THEME_SIZE_MAX = 32
export const READER_THEME_LINE_MIN = 1.2
export const READER_THEME_LINE_MAX = 2
/** Under these ratios a theme is not saved: the text (WCAG 1.4.3) and the underlined links. */
export const READER_TEXT_CONTRAST = 4.5
export const READER_LINK_CONTRAST = 3

export interface ReaderTheme {
  id: string
  name: string
  /** `#RRGGBB`, as are `fg` and `link`. */
  bg: string
  fg: string
  link: string
  font: (typeof READER_THEME_FONTS)[number]
  /** Size of the text in pixels (the board's points). */
  size: number
  lineHeight: number
  width: (typeof READER_THEME_WIDTHS)[number]
}

/** What a profile reads with: `auto` (light or dark as the system), a theme of Lucium, or `u:<id>` for one of the person's. */
export type ReaderThemeRef = 'auto' | ReaderBuiltinId | `u:${string}`

/**
 * The contrast of two `#RRGGBB` colours, and the colour nearest a given one that reaches a ratio on a background (same hue, only darker or
 * lighter). Self-contained: its source is also written into the script of the reader page, so the sheet and the checks cannot disagree.
 */
export function readerColourTools(): { ratio(a: string, b: string): number; passing(colour: string, bg: string, min: number): string } {
  const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const luminance = (hex: string): number => {
    const [r, g, b] = rgb(hex).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4)))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const ratio = (a: string, b: string): number => {
    const x = luminance(a)
    const y = luminance(b)
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  }
  const passing = (colour: string, bg: string, min: number): string => {
    if (ratio(colour, bg) >= min) return colour
    const from = rgb(colour)
    // Towards black and towards white, the same way for both: the first mix that passes is the nearest colour.
    for (let step = 1; step <= 100; step++) {
      for (const end of ratio('#000000', bg) >= ratio('#FFFFFF', bg) ? [0, 255] : [255, 0]) {
        const mixed = '#' + from.map((v) => Math.round(v + ((end - v) * step) / 100).toString(16).padStart(2, '0')).join('').toUpperCase()
        if (ratio(mixed, bg) >= min) return mixed
      }
    }
    return ratio('#000000', bg) >= ratio('#FFFFFF', bg) ? '#000000' : '#FFFFFF'
  }
  return { ratio, passing }
}

const colour = (value: unknown): string | null => (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : null)
const within = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max

export const isReaderThemeId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(value)

/** A theme of the person, checked: null when anything is out of its bounds, or when the text or the links could not be read on the background. */
export function cleanReaderTheme(raw: unknown): ReaderTheme | null {
  if (typeof raw !== 'object' || raw === null) return null
  const t = raw as Record<string, unknown>
  const [bg, fg, link] = [colour(t['bg']), colour(t['fg']), colour(t['link'])]
  const name = typeof t['name'] === 'string' ? t['name'].replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''
  const font = READER_THEME_FONTS.find((f) => f === t['font'])
  const width = READER_THEME_WIDTHS.find((w) => w === t['width'])
  if (!isReaderThemeId(t['id']) || !bg || !fg || !link || !name || name.length > READER_THEME_NAME_MAX || /\p{Surrogate}/u.test(name) || !font || !width) return null
  if (!within(t['size'], READER_THEME_SIZE_MIN, READER_THEME_SIZE_MAX) || !within(t['lineHeight'], READER_THEME_LINE_MIN, READER_THEME_LINE_MAX)) return null
  const { ratio } = readerColourTools()
  if (ratio(fg, bg) < READER_TEXT_CONTRAST || ratio(link, bg) < READER_LINK_CONTRAST) return null
  return { id: t['id'], name, bg, fg, link, font, size: Math.round(t['size']), lineHeight: Math.round(t['lineHeight'] * 10) / 10, width }
}

/** The list as the settings keep it: the themes that pass, one per id, twelve at most. */
export function cleanReaderThemes(raw: unknown): ReaderTheme[] {
  if (!Array.isArray(raw)) return []
  const kept = new Map<string, ReaderTheme>()
  for (const item of raw) {
    const theme = cleanReaderTheme(item)
    if (theme && !kept.has(theme.id) && kept.size < READER_THEMES_MAX) kept.set(theme.id, theme)
  }
  return [...kept.values()]
}

export function isReaderThemeRef(value: unknown): value is ReaderThemeRef {
  if (typeof value !== 'string') return false
  return value === 'auto' || (READER_BUILTIN_IDS as readonly string[]).includes(value) || (value.startsWith('u:') && isReaderThemeId(value.slice(2)))
}

export function cleanReaderThemeByProfile(raw: unknown): Record<string, ReaderThemeRef> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
  const entries = Object.entries(raw).filter((e): e is [string, ReaderThemeRef] => /^[A-Za-z0-9_-]{1,32}$/.test(e[0]) && e[0] !== '__proto__' && isReaderThemeRef(e[1]) && e[1] !== 'auto')
  return Object.fromEntries(entries.slice(0, 64))
}

/** What the reader page asks: choose a theme, keep one (new, edited, renamed or copied; `use` also chooses it) or delete one. */
export type ReaderThemeChange = { kind: 'choose'; ref: ReaderThemeRef } | { kind: 'save'; theme: ReaderTheme; use: boolean } | { kind: 'delete'; id: string }

export interface ReaderThemeSettings {
  readerThemes: ReaderTheme[]
  readerThemeByProfile: Record<string, ReaderThemeRef>
}

/** The theme a profile reads with: `auto` when it chose none, or one that is gone. */
export function chosenReaderTheme(settings: ReaderThemeSettings, profileId: string): ReaderThemeRef {
  const ref = settings.readerThemeByProfile[profileId] ?? 'auto'
  return ref.startsWith('u:') && !settings.readerThemes.some((t) => `u:${t.id}` === ref) ? 'auto' : ref
}

/** The settings after a change, or null when it changes nothing (a thirteenth theme, an unknown one). */
export function readerThemePatch(settings: ReaderThemeSettings, profileId: string, change: ReaderThemeChange): Partial<ReaderThemeSettings> | null {
  const { readerThemes: themes, readerThemeByProfile: byProfile } = settings
  const chosen = (ref: ReaderThemeRef): Record<string, ReaderThemeRef> => cleanReaderThemeByProfile({ ...byProfile, [profileId]: ref })
  if (change.kind === 'choose') {
    if (change.ref === (byProfile[profileId] ?? 'auto') || (change.ref.startsWith('u:') && !themes.some((t) => `u:${t.id}` === change.ref))) return null
    return { readerThemeByProfile: chosen(change.ref) }
  }
  if (change.kind === 'delete') {
    if (!themes.some((t) => t.id === change.id)) return null
    // Every profile that read with it goes back to `auto`.
    return { readerThemes: themes.filter((t) => t.id !== change.id), readerThemeByProfile: Object.fromEntries(Object.entries(byProfile).filter(([, ref]) => ref !== `u:${change.id}`)) }
  }
  const at = themes.findIndex((t) => t.id === change.theme.id)
  if (at < 0 && themes.length >= READER_THEMES_MAX) return null
  const next = at < 0 ? [...themes, change.theme] : themes.map((t, i) => (i === at ? change.theme : t))
  return { readerThemes: next, ...(change.use ? { readerThemeByProfile: chosen(`u:${change.theme.id}`) } : {}) }
}
