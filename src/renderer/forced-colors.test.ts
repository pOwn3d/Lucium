// Forced colours (Windows High Contrast, Linux contrast themes, `forced-colors: active`): the system takes the fills and the shadows away, so a surface
// drawn by a fill or a shadow loses its edge and a selected row loses its mark. `forced-colors.css` gives the main surfaces a real edge and the selected
// states a mark that does not depend on a fill. Measured on the sheet (nothing opens a window): which surfaces it covers, that it speaks only in system
// colour keywords, that nothing of it applies outside the media block, and that every window of the interface loads it.

import { describe, expect, it } from 'vitest'
import sheet from './forced-colors.css?raw'
import uiSheet from './ui/ui.css?raw'

const others = import.meta.glob('./*.css', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
import main from './main.tsx?raw'
import overlay from './overlay.tsx?raw'
import settings from './settings.tsx?raw'
import littlearc from './littlearc.tsx?raw'
import taskmanager from './taskmanager.tsx?raw'

const pages = import.meta.glob('./*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const scripts = import.meta.glob(['./*.ts', './*.tsx', '!./*.test.ts', '!./*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>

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
  // The ring of the media player is a shadow (it follows the theme now), which forced colours drop.
  'the edge of the media player': { selector: '.media-player .mp-clip', does: EDGE },
  'the mark of a selected row of the sidebar': { selector: '.sidebar .tab.active', does: MARK },
  'the mark of the page of Settings that is shown': { selector: ".settings-cat[aria-current='page']", does: MARK },
  'the mark of the result chosen in the command bar': { selector: '.results li.selected', does: /background:\s*Highlight/ },
  'the edge of a switch': { selector: ":root .settings-window input[type='checkbox'][role='switch'] {", does: /outline:\s*1px solid ButtonText/ },
  'a switch that is on': { selector: ":root .settings-window input[type='checkbox'][role='switch']:checked {", does: /background:\s*Highlight/ },
  'a switch of the translation panel that is on': { selector: ":root .translate-pop input[type='checkbox'][role='switch']:checked {", does: /background:\s*Highlight/ },
  'the colour of a link-button': { selector: ':root .link-button.link-button {', does: /color:\s*LinkText/ },
  'the mark of the active favourite': { selector: '.sidebar .favorite.active {', does: MARK },
  'the mark of the current line of a split view': { selector: '.sidebar .split-row.current {', does: MARK },
  'the mark of the current profile': { selector: '.profile-pick.current .profile-avatar {', does: MARK },
  'the mark of the current chip of the spaces': { selector: '.sm-panel .sm-chip.current {', does: MARK },
  'the mark of the selected card of ⌃Tab': { selector: '.tc-card.selected {', does: MARK },
  'the mark of the « i » of « En savoir plus » while its popover is open': { selector: ".pref-learn[aria-expanded='true']", does: MARK },
  'the ring of a thumb of the colour pad': { selector: '.bx-thumb:focus-visible {', does: MARK },
  'the ring of the bubble of an « i »': { selector: '.pref-info:focus-visible::after {', does: MARK },
  // The components of the new interface (ui/ui.css): the surfaces drawn by a shadow, the buttons drawn by a fill, the states told by a fill.
  'the edge of a menu of the new interface': { selector: ':root .lu-menu {', does: EDGE },
  'the edge of a popover of the new interface': { selector: ':root .lu-popover {', does: EDGE },
  'the edge of a sheet of the new interface': { selector: ':root .lu-sheet {', does: EDGE },
  'the edge of a dialogue of the new interface': { selector: ':root .lu-dialog {', does: EDGE },
  'the edge of a banner of the new interface': { selector: ':root .lu-banner {', does: EDGE },
  'the edge of a filled button': { selector: ':root .lu-btn.primary {', does: /outline:\s*1px solid ButtonText/ },
  'the edge of a button of danger': { selector: ':root .lu-btn.danger {', does: /outline:\s*1px solid ButtonText/ },
  'the edge of a secondary button': { selector: ':root .lu-btn.secondary {', does: /outline:\s*1px solid ButtonText/ },
  'the mark of the chosen segment': { selector: ":root .lu-segmented button[aria-checked='true'] {", does: MARK },
  'the mark of the selected row of a list': { selector: ':root .lu-row.selected {', does: MARK },
  'the entry of a menu that has the focus': { selector: ':root .lu .lu-menu-row:focus {', does: /background:\s*Highlight/ },
  'the entry of danger of a menu that has the focus': { selector: ':root .lu .lu-menu-row.danger:focus {', does: /background:\s*Highlight/ },
  'the edge of a switch of the new interface': { selector: ':root .lu-switch {', does: /outline:\s*1px solid ButtonText/ },
  'a switch of the new interface that is on': { selector: ":root .lu-switch[aria-checked='true'] {", does: /background:\s*Highlight/ },
  'a checkbox that is checked': { selector: ":root .lu-check input[type='checkbox']:checked {", does: /background:\s*Highlight/ },
  'a segment of the gauge of strength that is lit': { selector: ':root .lu-gauge span.on {', does: /background:\s*Highlight/ },
  // The small windows: About, the floating video, the call window, the bars of the drawing on a shared window and on a page, the Extensions page.
  'the edge of the cards of About': { selector: '.about-card', does: EDGE },
  'the edge of the buttons of a panel and of Settings': { selector: ':root .tk-btn:not(:focus-visible) {', does: /outline:\s*1px solid ButtonText/ },
  'the edge of the bar of the floating video': { selector: '.fv-foot', does: EDGE },
  'the played part of the floating video': { selector: '.fv-progress i', does: /background:\s*Highlight/ },
  // The track of the seek bar is a gradient, which forced colours drop: without an edge only the thumb is left.
  'the edge of the seek track of the floating video': { selector: '.fv-seek::-webkit-slider-runnable-track', does: /outline:\s*1px solid ButtonText/ },
  'the thumb of the sliders of the floating video': { selector: '.fv-slider::-webkit-slider-thumb', does: /background:\s*ButtonText/ },
  'the edge of an answer of the call window': { selector: 'body.call-window .cw-ask button', does: /outline:\s*1px solid ButtonText/ },
  'the pressed control of the floating video': { selector: ".fv-icon[aria-pressed='true']", does: MARK },
  'the pressed tool of a shared window': { selector: ".ws-tools button[aria-pressed='true']", does: MARK },
  'the pressed mode of a shared window': { selector: ".ws-segment button[aria-pressed='true']", does: MARK },
  'the chosen colour of a shared window': { selector: ".ws-swatch[aria-pressed='true']", does: MARK },
  'the chosen width of a shared window': { selector: ".ws-width[aria-pressed='true']", does: MARK },
  'the pressed tool of the drawing on a page': { selector: ".page-annotate-bar [aria-pressed='true']", does: MARK },
  'the chosen entry of a popover of the drawing on a page': { selector: ".page-annotate-popover [aria-pressed='true']", does: MARK },
  'the pressed filter of the Extensions page': { selector: ".xp-filters [aria-pressed='true']", does: MARK }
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

  it('marks the states only: no frame of Highlight on the same element at rest', () => {
    const atRest = ['.sidebar .favorite', '.sidebar .split-row', '.profile-pick', '.sm-panel .sm-chip', '.tc-card', '.bx-thumb', '.pref-info', '.pref-info::after', '.pref-learn']
    const framed = rules.filter((r) => r.body.includes('Highlight')).flatMap((r) => r.selector.split(/\s*,\s*/))
    expect(framed.filter((selector) => atRest.includes(selector))).toEqual([])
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

  // A surface of the new interface that is lifted by the shadow `--ombre` has no edge when forced colours drop the shadow: each one needs its rule above.
  it('gives an edge to every component of ui/ui.css that is drawn by the shadow --ombre', () => {
    const uiRules = [...uiSheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((r) => ({ selector: r[1]!.trim().replace(/\s+/g, ' '), body: r[2]! }))
    const lifted = uiRules.filter((r) => /box-shadow:\s*var\(--ombre\)/.test(r.body)).flatMap((r) => r.selector.split(/\s*,\s*/))
    expect(lifted.length).toBeGreaterThanOrEqual(4)
    const edged = rules.filter((r) => EDGE.test(r.body)).flatMap((r) => r.selector.split(/\s*,\s*/))
    expect(lifted.filter((selector) => !edged.includes(`:root ${selector}`))).toEqual([])
  })

  it.each(Object.entries({ main, overlay, settings, littlearc, taskmanager }))('is loaded by the window %s', (_name, source) => {
    expect(source).toContain("import './forced-colors.css'")
  })

  // Every page of the interface, read from the folder: a new window cannot be forgotten.
  it.each(Object.keys(pages))('is loaded by the script of %s', (page) => {
    const script = /<script[^>]*\ssrc="\.\/([\w-]+\.tsx?)"/.exec(pages[page]!)?.[1]
    expect(script, page).toBeDefined()
    expect(scripts[`./${script}`]).toContain("import './forced-colors.css'")
  })

  // A colour the user picks for a stroke is the content of its button: replaced by the system, every swatch would look the same.
  it.each(['.ws-swatch', '.page-annotate-swatch', '.page-annotate-dot', '.page-annotate-dot-color'])('leaves their colour to the swatches %s', (name) => {
    const kept = rules.filter((r) => /forced-color-adjust:\s*none/.test(r.body)).flatMap((r) => r.selector.split(/\s*,\s*/))
    expect(kept).toContain(name)
  })

  // A rule of the sheets that load after this one wins on weight (the specificity), not on its place in the media block: a rule that only exists is not enough.
  describe('weighs more than the rules of the other sheets that it must beat', () => {
    const parts = (selector: string) => selector.split(/,(?![^(]*\))/).map((part) => part.trim())
    /** The weight of a selector as [ids, classes + attributes + pseudo-classes, types + pseudo-elements]; the content of :is() and :not() counts as its first branch. */
    const weight = (selector: string): [number, number, number] => {
      const flat = selector.replace(/:(?:is|not|where)\(([^)]*)\)/g, (_m, inner: string) => (_m.startsWith(':where') ? '' : ` ${inner.split(',')[0]} `))
      const pseudoElements = (flat.match(/::[a-z-]+/g) ?? []).length
      const rest = flat.replace(/::[a-z-]+/g, '')
      const attributes = (rest.match(/\[[^\]]*\]/g) ?? []).length
      const noAttributes = rest.replace(/\[[^\]]*\]/g, '')
      const ids = (noAttributes.match(/#[\w-]+/g) ?? []).length
      const classes = (noAttributes.match(/\.[\w-]+/g) ?? []).length + (noAttributes.match(/:[a-z-]+/g) ?? []).length + attributes
      const types = (noAttributes.replace(/[.#:][\w-]+/g, ' ').match(/(?:^|[\s>+~])[a-z][\w-]*/gi) ?? []).length + pseudoElements
      return [ids, classes, types]
    }
    const heavier = (a: [number, number, number], b: [number, number, number]) => a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2]
    const rulesOfSheet = (text: string) => [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)].map((r) => ({ selector: r[1]!.trim().replace(/\s+/g, ' '), body: r[2]! }))
    const elsewhere = Object.entries(others).filter(([name]) => name !== './forced-colors.css').flatMap(([name, text]) => rulesOfSheet(text).map((r) => ({ ...r, name })))

    /** Which of the switch rules a selector is: its place (a window of its own, or the Settings sheet, or none), its pseudo-element and its state. */
    const kindOfSwitch = (selector: string, sheetName = '') => `${selector.includes('.settings-window') || sheetName === './settings.css' ? 'settings' : selector.includes('.translate-pop') ? 'translate' : 'any'}|${selector.includes('::after') ? 'thumb' : 'track'}|${/:checked/.test(selector) ? 'on' : /:disabled/.test(selector) ? 'disabled' : 'off'}`

    it('on the switches of Settings and of the translation panel, in each state', () => {
      const mine = rules.flatMap((r) => parts(r.selector).filter((s) => s.includes("[role='switch']")).map((s) => ({ s, kind: kindOfSwitch(s) })))
      const theirs = elsewhere.flatMap((r) => parts(r.selector).filter((s) => s.includes("[role='switch']") && !s.includes(':focus')).map((s) => ({ s, kind: kindOfSwitch(s, r.name), name: r.name })))
      expect(mine.length).toBeGreaterThan(8)
      const lost: string[] = []
      for (const t of theirs) {
        const wins = mine.filter((m) => m.kind === t.kind)
        // Only a place and a state that the sheet of forced colours speaks of is compared; 'any' is the general rule, which the window rules replace.
        if (wins.length === 0) continue
        if (!wins.some((m) => heavier(weight(m.s), weight(t.s)))) lost.push(`${t.name} ${t.s} [${weight(t.s)}] beats ${wins.map((m) => `${m.s} [${weight(m.s)}]`).join(' / ')}`)
      }
      expect(lost).toEqual([])
    })

    it('on the rules of the same name in ui/ui.css (the components of the new interface)', () => {
      const mine = rules.flatMap((r) => parts(r.selector)).filter((s) => s.startsWith(':root .lu'))
      expect(mine.length).toBeGreaterThan(15)
      const theirs = rulesOfSheet(uiSheet).flatMap((r) => parts(r.selector))
      const lost = mine.flatMap((s) => theirs.filter((t) => `:root ${t}` === s && !heavier(weight(s), weight(t))).map((t) => `${s} [${weight(s)}] does not beat ${t} [${weight(t)}]`))
      expect(lost).toEqual([])
    })

    // floating-video.css loads after this sheet in the build: at equal weight its white fill wins.
    it.each(['.fv-progress i', '.fv-slider::-webkit-slider-thumb', '.fv-seek::-webkit-slider-thumb'])('on the fill of the floating video %s', (name) => {
      const fills = (body: string) => /(?<![-\w])background\s*:/.test(body)
      const mine = rules.filter((r) => fills(r.body)).flatMap((r) => parts(r.selector)).filter((s) => s.replace(/^:root /, '') === name)
      const theirs = elsewhere.filter((r) => r.name === './floating-video.css' && fills(r.body)).flatMap((r) => parts(r.selector)).filter((s) => s === name)
      expect(theirs.length).toBeGreaterThan(0)
      expect(mine.some((m) => theirs.every((t) => heavier(weight(m), weight(t)))), `${mine.join(', ')} does not beat ${name}`).toBe(true)
    })

    it('on every rule that sets the colour of a link-button', () => {
      const mine = rules.flatMap((r) => parts(r.selector).filter((s) => s.endsWith('.link-button') && !/:/.test(s.replace(/^:root/, ''))))
      expect(mine.length).toBeGreaterThan(0)
      const lost = elsewhere
        .flatMap((r) => parts(r.selector).filter((s) => /\.link-button$/.test(s) && /(?<![-\w])color\s*:/.test(r.body)).map((s) => ({ s, name: r.name })))
        .filter((t) => !mine.some((m) => heavier(weight(m), weight(t.s))))
      expect(lost.map((t) => `${t.name} ${t.s}`)).toEqual([])
    })
  })
})
