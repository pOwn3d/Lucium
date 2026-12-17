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

// SPEC § 6.1: the address is the flexible part of the row, between the two groups. It used to be laid over the bar (absolute) with a room reserved on both sides by a
// width the component measured: whenever that figure was wrong or the groups were unequal, the field ran over the buttons of the right group (« Plus », the
// extensions) up to the edge of the bar, or left a wide empty space after the buttons of the left one.
describe('the address between the two groups', () => {
  it('is a flexible item of the row, not a box laid over the bar', () => {
    const address = rule('.tb-address')
    expect(address).not.toMatch(/position:\s*absolute/)
    expect(address).toMatch(/flex:\s*1 1 0/)
    expect(address).toMatch(/min-width:\s*0/)
    // Too narrow a bar clips the field to its room instead of letting its content spill over the neighbouring buttons.
    expect(address).toMatch(/overflow:\s*hidden/)
  })

  it('lets the text control take all the room between the padlock and the link button, text left', () => {
    const url = rule('.tb-url')
    // flex-basis 0 with a grow of 1: a `0 1 auto` would shrink the clickable zone to the length of the text.
    expect(url).toMatch(/flex:\s*1 1 0/)
    expect(url).toMatch(/min-width:\s*0/)
    expect(url).toMatch(/justify-content:\s*flex-start/)
  })

  it('keeps a margin on each side, so that it never touches a button', () => {
    expect(rule('.tb-address')).toMatch(/margin:\s*0 var\(--e-2\)/)
  })

  it('leaves the two groups at the width of their buttons: only the address gives way', () => {
    expect(rule('.tb-left, .tb-right')).toMatch(/flex:\s*none/)
  })

  it('has no measured reserve left in the component or in the stylesheet', () => {
    const component = readFileSync(fileURLToPath(new URL('./Toolbar.tsx', import.meta.url)), 'utf8')
    expect(component).not.toContain('--tb-side')
    expect(css).not.toContain('--tb-side')
  })
})
