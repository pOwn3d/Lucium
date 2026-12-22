// The appearance styles the person keeps (« Mes styles » of the theme panel): a name and a theme, a list of the application and not of a space.
// Pure: the reducer (sidebar-settings.ts), the reading of a saved state (sidebar-state.ts) and the panel read the same rules.

import { hasHiddenCharacter } from './boost-css'
import { isRecord } from './record'
import { cleanId, printable } from './state-clean'
import { cleanTheme, isHex, type SpaceTheme } from './theme'

export interface ThemeStyle {
  id: string
  name: string
  theme: SpaceTheme
}

/** A list the person reads whole in a panel, not a library. */
export const THEME_STYLES_MAX = 20
export const THEME_STYLE_NAME_MAX = 40

/** The name as it is kept, or null when it is refused: nothing left, too long (never cut silently: the person typed it), or with characters that do not show. */
export function themeStyleName(value: unknown): string | null {
  const name = printable(value, Infinity)?.trim()
  return name && name.length <= THEME_STYLE_NAME_MAX && !hasHiddenCharacter(name) ? name : null
}

/** A theme for a style: null when the value is not one (`cleanTheme` alone would turn anything into the default theme, which nobody saved). */
function styleTheme(value: unknown): SpaceTheme | null {
  if (!isRecord(value) || !Array.isArray(value['baseColors']) || !value['baseColors'].some(isHex)) return null
  return cleanTheme(value as Partial<SpaceTheme>)
}

/** A style from its parts, or null: the one door of a new style and of a saved one. */
function styleOf(id: string, name: unknown, theme: unknown): ThemeStyle | null {
  const kept = themeStyleName(name)
  const look = styleTheme(theme)
  return kept !== null && look !== null ? { id, name: kept, theme: look } : null
}

/** The styles of a saved state: an unusable entry (or a second one under the same id) is dropped without costing its neighbours. */
export function cleanThemeStyles(raw: unknown): ThemeStyle[] {
  const out: ThemeStyle[] = []
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (out.length >= THEME_STYLES_MAX) break
    if (!isRecord(entry)) continue
    const id = cleanId(entry['id'])
    const style = id === null || out.some((each) => each.id === id) ? null : styleOf(id, entry['name'], entry['theme'])
    if (style) out.push(style)
  }
  return out
}

/** The list with one more style; the same list when the name or the theme is refused, or when it is full (nothing is pushed out). */
export function withThemeStyle(styles: ThemeStyle[], id: string, name: unknown, theme: unknown): ThemeStyle[] {
  if (styles.length >= THEME_STYLES_MAX) return styles
  const style = styleOf(id, name, theme)
  return style ? [...styles, style] : styles
}

/** The list with a style renamed (its theme untouched); the same list when the style is gone or the name refused. */
export function withThemeStyleName(styles: ThemeStyle[], id: unknown, name: unknown): ThemeStyle[] {
  const kept = themeStyleName(name)
  if (kept === null || !styles.some((style) => style.id === id && style.name !== kept)) return styles
  return styles.map((style) => (style.id === id ? { ...style, name: kept } : style))
}
