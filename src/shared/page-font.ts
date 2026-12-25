// The font imposed on every page (Settings › Apparence › Accessibilité), with exceptions per site. It is the font rule of the Tweaks (boost.ts) applied to all
// sites: only the system fonts of the grid, nothing carried nor downloaded. Off ('') by default, and then nothing is added to a page.

import { normalizeBlockHost } from './blocker'
import { BOOST_FONTS, fontById, TEXT_ELEMENTS, type BoostFont } from './boost'
import type { Settings } from './model'
import { matchesHost } from './url'

/** The fonts the setting offers: those of macOS in the grid of the Tweaks (the ones Lucium carries are left out). */
export const PAGE_FONTS: readonly BoostFont[] = BOOST_FONTS.filter((font) => font.file === undefined)

export const PAGE_FONT_EXCEPTIONS_MAX = 100

/** The elements that draw icons with a font, beyond those the Tweaks already leave alone: their glyphs would turn into words. */
const ICON_ELEMENTS = ':not([class*="material-" i]):not([class*="symbol" i]):not([class*="glyph" i]):not([data-icon])'

/** What is inside code keeps the font of its code: the spans of a syntax colouring are matched by themselves, and would lose the fixed width. */
const INSIDE_CODE = ':not(pre *):not(code *):not(kbd *):not(samp *)'

/** A saved value: the id of an offered font, else off. */
export function cleanPageFont(value: unknown): string {
  return PAGE_FONTS.some((font) => font.id === value) ? (value as string) : ''
}

/** A saved list of excepted sites: valid hosts only, each once, bounded. */
export function cleanPageFontExceptions(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const hosts = new Set<string>()
  for (const entry of value) {
    const host = normalizeBlockHost(entry)
    if (host) hosts.add(host)
    if (hosts.size >= PAGE_FONT_EXCEPTIONS_MAX) break
  }
  return [...hosts]
}

/** The stylesheet the page at `url` is given, or '' (off, or a site in exception, subdomains included). */
export function pageFontCss(settings: Pick<Settings, 'pageFont' | 'pageFontExceptions'>, url: string): string {
  const font = fontById(cleanPageFont(settings.pageFont))
  if (!font || settings.pageFontExceptions.some((host) => matchesHost(host, url))) return ''
  return `${TEXT_ELEMENTS}${ICON_ELEMENTS}${INSIDE_CODE} { font-family: ${font.family} !important; }`
}
