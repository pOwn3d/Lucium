// The JSON viewer's sheet: what is said of a value that is wider than the page. A number (« 12345678901234567890 ») or a key must never be cut by an
// ellipsis, the tree scrolls sideways instead; only a text is cut. Layout cannot be measured without a browser, so the rules themselves are checked.

import { describe, expect, it } from 'vitest'
import css from './json-view.css?raw'

/** The declarations of the rules whose selector list contains `selector`, joined. */
function declarations(selector: string): string {
  const found: string[] = []
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]!.replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((part) => part.trim())
    if (selectors.includes(selector)) found.push(match[2]!)
  }
  return found.join(';')
}

describe('json-view.css, a value wider than the page', () => {
  for (const name of ['k', 'n', 'b', 'z', 'p', 'cnt']) {
    it(`never shrinks nor cuts .${name}`, () => {
      const rules = declarations(`.r > .${name}`)
      expect(rules).toMatch(/flex:\s*none/)
      expect(rules).toMatch(/min-width:\s*max-content/)
      expect(rules).not.toMatch(/text-overflow:\s*ellipsis/)
    })
  }

  it('does not give the generic ellipsis to a number or a key', () => {
    const generic = declarations('.r > span:not(.tg):not(.acts)')
    expect(generic).toMatch(/text-overflow:\s*ellipsis/)
    expect(declarations('.r > .n')).toMatch(/text-overflow:\s*clip/)
    expect(declarations('.r > .k')).toMatch(/text-overflow:\s*clip/)
  })

  it('lets a row be as wide as its content and the tree scroll sideways', () => {
    const row = declarations('.r')
    expect(row).toMatch(/width:\s*max-content/)
    expect(row).toMatch(/min-width:\s*100%/)
    expect(row).not.toMatch(/right:\s*0/)
    expect(declarations('.jv-tree')).toMatch(/overflow-x:\s*auto/)
  })

  it('still cuts a text', () => {
    expect(declarations('.r > .s')).toMatch(/min-width:\s*0/)
  })
})

describe('json-view.css, « Brut » with a long text', () => {
  it('takes the box of the viewer out of the layout, so the sticky bar holds over the whole text', () => {
    expect(declarations('.jv.jv-raw')).toMatch(/display:\s*contents/)
    expect(declarations('.jv-bar')).toMatch(/position:\s*sticky/)
  })

  it('keeps the foot at the bottom of the window, with room under the text', () => {
    expect(declarations('.jv-raw .jv-foot')).toMatch(/position:\s*fixed/)
    expect(declarations('.jv-raw .jv-foot')).toMatch(/bottom:\s*0/)
    expect(declarations('.jv-raw ~ pre')).toMatch(/margin-bottom:/)
  })
})

describe('json-view.css, « Brut » selected and placed', () => {
  it('keeps the words of the bar and of the foot out of a « select all », so only the text is copied', () => {
    expect(declarations('.jv-raw .jv-bar')).toMatch(/user-select:\s*none/)
    expect(declarations('.jv-raw .jv-foot')).toMatch(/user-select:\s*none/)
  })

  it('starts the text right under the bar: no margin nor the room Chromium keeps for its box', () => {
    expect(declarations('.jv-raw ~ pre')).toMatch(/margin-top:\s*0/)
    expect(declarations('.jv-raw ~ pre')).toMatch(/padding-top:\s*0/)
  })
})
