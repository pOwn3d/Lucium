// The focus of the find bar belongs to the rounded pill (`.fb-field:focus-within`), not to a rectangular outline: that square blue ring on the field was
// ugly on a rounded pill. Forced colours drop shadows, so the outline stays there (and only there) to keep the focus visible.

import { describe, expect, it } from 'vitest'
import sheet from './find-bar.css?raw'

const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const forced = code.match(/@media \(forced-colors: active\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/)?.[1] ?? ''
const normal = code.replace(forced, '')
const bodyOf = (css: string, selector: string) => css.match(new RegExp(`${selector.replace(/[.:()]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

describe('the focus of the find bar field', () => {
  it('is drawn on the pill by a border and a halo from tokens, with no outline', () => {
    const body = bodyOf(normal, '.fb-field:focus-within')
    expect(body).toMatch(/border-color:\s*var\(--accent\)/)
    expect(body).toMatch(/box-shadow:[^;]*var\(--accent-doux\)/)
    expect(normal).not.toMatch(/\.fb-field[^{]*\{[^}]*outline:\s*[^;0n]/)
  })

  it('keeps an outline in forced colours, in system colours', () => {
    expect(bodyOf(forced, '.fb-field:focus-within')).toMatch(/outline:\s*2px solid Highlight/)
    expect(bodyOf(forced, '.fb-field.none')).toMatch(/outline:\s*2px solid CanvasText/)
  })

  it('keeps the miss in the danger colour, and writes no colour of its own', () => {
    expect(bodyOf(normal, '.fb-field.none')).toMatch(/border-color:\s*var\(--danger\)/)
    expect(normal).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i)
  })
})
