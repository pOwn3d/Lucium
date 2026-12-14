// Reads the one thing the import sheet needs from a freedesktop `.desktop` file (Linux): the name the system gives the application.
// The file is written by another program: only the unlocalized `Name=` of the `[Desktop Entry]` group is taken, and nothing is guessed.

import { printable } from './state-clean'

/** The escapes the Desktop Entry Specification allows in a string value. */
const ESCAPES: Readonly<Record<string, string>> = { s: ' ', n: '\n', t: '\t', r: '\r', '\\': '\\' }

/**
 * The name of the entry, cut to `max`; null when the file gives none: no `Name=`, an entry hidden from the menus (`NoDisplay`, `Hidden`:
 * a handler, not the application the person knows) or a value that spans several lines.
 */
export function desktopEntryName(text: string, max: number): string | null {
  let inEntry = false
  let name: string | undefined
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('[')) {
      inEntry = line === '[Desktop Entry]'
      continue
    }
    const equals = line.indexOf('=')
    if (!inEntry || equals < 0) continue
    // `Name[fr]` is another key: the localized names are not read.
    const key = line.slice(0, equals).trimEnd()
    const value = line.slice(equals + 1).trimStart()
    if ((key === 'NoDisplay' || key === 'Hidden') && value === 'true') return null
    if (key === 'Name') name ??= value
  }
  const unescaped = name?.replace(/\\([sntr\\])/g, (_, c: string) => ESCAPES[c]!)
  if (unescaped === undefined || /[\n\r]/.test(unescaped)) return null
  return printable(unescaped, max)?.trim() || null
}
