import { describe, expect, it } from 'vitest'
import accentCss from '../renderer/accent.css?raw'
import { ACCENT_ATTRIBUTE, ACCENT_COLORS, ACCENT_IDS, DEFAULT_ACCENT, applyAccent, cleanAccent } from './accent'
import { contrastOf } from './theme'

/** The value of a property in the block of an accent, as its two schemes. */
function pair(accent: string, name: string): [light: string, dark: string] {
  const block = new RegExp(`:root\\[data-accent='${accent}'\\],[^{]*\\{([^}]*)\\}`).exec(accentCss)?.[1] ?? ''
  const found = new RegExp(`(?<![-\\w])${name}: light-dark\\((#[0-9A-Fa-f]{6}), (#[0-9A-Fa-f]{6})\\)`).exec(block)
  return [found?.[1] ?? `missing ${name}`, found?.[2] ?? `missing ${name}`]
}

const CHOSEN = ACCENT_IDS.filter((id) => id !== DEFAULT_ACCENT)
// The grounds of the two schemes (tokens.css --fond / --surface), the ink written on the accent and the text of a soft ground.
const GROUNDS = { light: ['#FFFFFF', '#F5F4F8'], dark: ['#2A2A33', '#1E1E25'] }
const ON_ACCENT = { light: '#FFFFFF', dark: '#16141F' }
const TEXT = { light: '#16141F', dark: '#F4F3F8' }

describe('the accent colours', () => {
  it('are the same in accent.css and in the table the interface draws the swatches with', () => {
    for (const id of CHOSEN) {
      expect(pair(id, '--accent'), id).toEqual([ACCENT_COLORS[id].light, ACCENT_COLORS[id].dark])
      expect(pair(id, '--focus'), id).toEqual([ACCENT_COLORS[id].light, ACCENT_COLORS[id].dark])
    }
  })

  it('read at 4.5:1 on the surfaces of their scheme and under the ink written on them', () => {
    for (const id of ACCENT_IDS) {
      for (const scheme of ['light', 'dark'] as const) {
        for (const ground of GROUNDS[scheme]) expect(contrastOf(ACCENT_COLORS[id][scheme], ground), `${id} ${scheme} on ${ground}`).toBeGreaterThanOrEqual(4.5)
        expect(contrastOf(ON_ACCENT[scheme], ACCENT_COLORS[id][scheme]), `${id} ${scheme} under its ink`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('keep their derived values readable: the accent text, on its soft ground too, and plain text on the soft ground', () => {
    for (const id of CHOSEN) {
      const text = pair(id, '--accent-text')
      const soft = pair(id, '--accent-soft')
      const strong = pair(id, '--accent-strong')
      for (const [at, scheme] of (['light', 'dark'] as const).entries()) {
        expect(contrastOf(text[at]!, soft[at]!), `${id} ${scheme} accent text on soft`).toBeGreaterThanOrEqual(4.5)
        expect(contrastOf(TEXT[scheme], soft[at]!), `${id} ${scheme} text on soft`).toBeGreaterThanOrEqual(4.5)
        expect(contrastOf(ON_ACCENT[scheme], strong[at]!), `${id} ${scheme} ink on the strong accent`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('put the chosen accent on the root, take it off for the default, and read anything else as the default', () => {
    const attributes = new Map<string, string>()
    const root = { setAttribute: (name: string, value: string) => void attributes.set(name, value), removeAttribute: (name: string) => void attributes.delete(name) }
    applyAccent(root, 'teal')
    expect(attributes.get(ACCENT_ATTRIBUTE)).toBe('teal')
    applyAccent(root, DEFAULT_ACCENT)
    expect(attributes.has(ACCENT_ATTRIBUTE)).toBe(false)
    applyAccent(root, 'amber')
    applyAccent(root, 'url(javascript:1)')
    expect(attributes.has(ACCENT_ATTRIBUTE)).toBe(false)
    expect(cleanAccent(12)).toBe(DEFAULT_ACCENT)
  })
})
