// Forced colours (Windows High Contrast, Linux contrast themes, `forced-colors: active`): the system takes the fills and the shadows away, so a surface
// drawn by a fill or a shadow loses its edge and a selected row loses its mark. `forced-colors.css` gives the main surfaces a real edge and the selected
// states a mark that does not depend on a fill. Measured on the sheet (nothing opens a window): which surfaces it covers, that it speaks only in system
// colour keywords, that nothing of it applies outside the media block, and that every window of the interface loads it.

import { describe, expect, it } from 'vitest'
import sheet from './forced-colors.css?raw'
import main from './main.tsx?raw'
import overlay from './overlay.tsx?raw'
import settings from './settings.tsx?raw'
import littlearc from './littlearc.tsx?raw'
import taskmanager from './taskmanager.tsx?raw'

const code = sheet.replace(/\/\*[\s\S]*?\*\//g, '')
const BLOCK = /@media \(forced-colors: active\)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g
const inside = [...code.matchAll(BLOCK)].map((m) => m[1]!).join('\n')
const rules = [...inside.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ selector: r[1]!.trim().replace(/\s+/g, ' '), body: r[2]!.trim() }))
const SYSTEM = /^(CanvasText|Canvas|Highlight|HighlightText|ButtonText|ButtonFace|ButtonBorder|LinkText|GrayText|Field|FieldText|transparent|currentColor)$/i

/** The surfaces of the interface, each with a selector a rule of the sheet must name and what that rule must do (the edge of a surface, the mark of a state). */
const EDGE = /outline:\s*1px solid CanvasText/
const MARK = /outline:\s*2px solid Highlight/
const SURFACES: Record<string, { selector: string; does: RegExp }> = {
  'the edge of the sidebar': { selector: '.sidebar {', does: EDGE },
  'the edge of the toolbar': { selector: '.toolbar {', does: EDGE },
  'the edge of the command bar': { selector: 'body:is(.overlay, .little) .palette', does: EDGE },
  'the edge of the site control centre': { selector: 'body.overlay .scc', does: EDGE },
  'the edge of the dialogs of Settings': { selector: '.settings-window .dialog', does: EDGE },
  'the edge of the find bar': { selector: '.fb', does: EDGE },
  'the edge of the Glance': { selector: '.pk-card', does: EDGE },
  'the edge of the mini window': { selector: 'body.little .la-header', does: EDGE },
  'the mark of a selected row of the sidebar': { selector: '.sidebar .tab.active', does: MARK },
  'the mark of the page of Settings that is shown': { selector: ".settings-cat[aria-current='page']", does: MARK },
  'the mark of the result chosen in the command bar': { selector: '.results li.selected', does: /background:\s*Highlight/ },
  'the edge of a switch': { selector: "input[type='checkbox'][role='switch'] {", does: /outline:\s*1px solid ButtonText/ },
  'a switch that is on': { selector: "input[type='checkbox'][role='switch']:checked {", does: /background:\s*Highlight/ },
  'the colour of a link-button': { selector: '.link-button {', does: /color:\s*LinkText/ }
}

describe('forced-colors.css', () => {
  it('holds nothing outside a `@media (forced-colors: active)` block: the normal rendering does not change', () => {
    expect(code.replace(BLOCK, '').trim()).toBe('')
    expect(rules.length).toBeGreaterThan(10)
  })

  it.each(Object.entries(SURFACES))('gives %s', (_name, { selector, does }) => {
    // `selector` ends with ' {' when it must be the whole selector of a rule (not a longer one that contains it).
    const whole = selector.endsWith(' {')
    const name = selector.replace(/ \{$/, '')
    const found = rules.filter((r) => (whole ? r.selector.split(/\s*,\s*/).includes(name) : r.selector.includes(name)))
    expect(found.some((r) => does.test(r.body)), selector).toBe(true)
  })

  it('writes colours as system keywords only: no hex, rgb(), hsl(), var() or named colour', () => {
    const wrong: string[] = []
    for (const rule of rules) {
      for (const [, property, value] of rule.body.matchAll(/([a-z-]+)\s*:\s*([^;]+)/g)) {
        if (!/color|background|outline|border|fill|stroke/.test(property!)) continue
        for (const word of value!.trim().split(/\s+/)) {
          if (/^[\d.]+(px|em|rem|%)?$|^(solid|dashed|none|auto|inherit|unset|\d+)$|^-?[\d.]+px$/.test(word) || /^(border|outline)/.test(word)) continue
          if (!SYSTEM.test(word)) wrong.push(`${rule.selector} { ${property}: ${value} }`)
        }
      }
    }
    expect(wrong).toEqual([])
  })

  it.each(Object.entries({ main, overlay, settings, littlearc, taskmanager }))('is loaded by the window %s', (_name, source) => {
    expect(source).toContain("import './forced-colors.css'")
  })
})
