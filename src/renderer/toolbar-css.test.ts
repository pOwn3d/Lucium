// The default bar of a page that declares no colour: the grey of a dark window in a normal window, the colour
// of the window's theme in a private one. The engine test reads the colours back from a real window; this keeps the rule in the stylesheet.

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'

const css = readFileSync(fileURLToPath(new URL('./toolbar.css', import.meta.url)), 'utf8')
/** The declarations of the first rule whose selector is exactly `selector`. */
const rule = (selector: string): string => {
  const start = css.indexOf(`${selector} {`)
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start))
}

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {} })
  setLanguage('fr')
})
afterEach(() => vi.unstubAllGlobals())

describe('the default bar', () => {
  it('is the grey surface of the tokens (--surface-3 in a dark window, --surface-2 in a light one), without a texture, in a normal window', () => {
    expect(rule('.shell')).toContain('--toolbar-bg: var(--surface-3)')
    expect(rule('.shell')).toContain('--toolbar-texture: none')
    expect(rule('.shell.light')).toContain('--toolbar-bg: var(--surface-2)')
  })

  it('is #24203F (--fixed-24203f of the palette, design handoff § 6.3) in faint diagonal stripes in a private window', () => {
    expect(rule('html.private .shell')).toContain('--toolbar-bg: var(--fixed-24203f)')
    expect(readFileSync(fileURLToPath(new URL('./palette.css', import.meta.url)), 'utf8')).toMatch(/--fixed-24203f:\s*#24203f;/)
    expect(rule('html.private .shell')).toMatch(/--toolbar-texture: repeating-linear-gradient\(135deg/)
  })

  it('paints the bar with the colour and the texture together', () => {
    expect(rule('.page-toolbar')).toMatch(/background-color: var\(--toolbar-bg\); background-image: var\(--toolbar-texture\)/)
  })
})
