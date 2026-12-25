// The icons of the error pages, drawn from the family of the interface (src/renderer/ui/icons, design handoff § 3) and inlined as markup:
// the page lives in the document of the failed load, where no file of the application can be reached.

import offline from '../renderer/ui/icons/lucium-offline.svg?raw'
import shield from '../renderer/ui/icons/lucium-shield.svg?raw'
import danger from '../renderer/ui/icons/lucium-danger.svg?raw'
import lock from '../renderer/ui/icons/lucium-lock.svg?raw'
import warning from '../renderer/ui/icons/lucium-warning.svg?raw'
import focus from '../renderer/ui/icons/lucium-focus.svg?raw'
import globe from '../renderer/ui/icons/lucium-globe.svg?raw'
import chevron from '../renderer/ui/icons/lucium-chevron-right.svg?raw'

const FILES = { offline, shield, danger, lock, warning, focus, globe, chevron } as const

export type ErrorIcon = keyof typeof FILES | 'lock-off'

/** The shapes of a file, without its `<title>` (French: the browser would show it as a tooltip, and the page says what happened in words). */
const shapes = (source: string): string => source.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '').replace(/<title>[\s\S]*?<\/title>/, '')

/** An icon at 12 px by default (the one of a pill), the stroke kept at 1.5 on the 16 px grid, decorative: the words beside it say what it shows. */
export function errorIcon(name: ErrorIcon, size = 12): string {
  return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${name === 'lock-off' ? `${shapes(lock)}<path d="M1.75 1.75l12.5 12.5"/>` : shapes(FILES[name])}</svg>`
}
