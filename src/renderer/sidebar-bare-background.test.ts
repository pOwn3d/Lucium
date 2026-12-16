// The sidebar over a picture or a video shows the picture as it is (card 1763): no blur behind anything of the sidebar, no automatic veil measured on the
// picture, no dark fade. The only layers over the picture are the faint even scrim it always had (20 %) and the veil the user sets in the Fond panel,
// whose « Côté texte » shape is the one gradient allowed. The sheet and the sources are read for what they declare; the rendering of the classes is in
// space-background-load.test.ts, and the picture itself needs a real window (the engine checks).

import { describe, expect, it } from 'vitest'
import sidebarCss from './sidebar.css?raw'
import sidebarSource from './Sidebar.tsx?raw'

interface Rule {
  selector: string
  body: string
}

/** The rules of the sheet (comments left out, at-rules read as their inner rules), as a selector and its declarations. */
function rulesOf(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: Rule[] = []
  const pattern = /([^{}]+)\{([^{}]*)\}/g
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) rules.push({ selector: match[1]!.trim().replace(/^@media[^{]*$/, ''), body: match[2]! })
  return rules
}

const rules = rulesOf(sidebarCss)
const onLayer = (rule: Rule): boolean => /\.(sidebar-background|space-background)\b/.test(rule.selector)

describe('the sidebar over a picture or a video (card 1763)', () => {
  it('reads the sheet as rules (the guards below would pass on an empty list)', () => {
    expect(rules.length).toBeGreaterThan(100)
    expect(rules.filter(onLayer).length).toBeGreaterThan(5)
  })

  it('has no blur and no backdrop filter anywhere in the sidebar sheet', () => {
    const blurred = rules.filter((rule) => /backdrop-filter|blur\(/.test(rule.body)).map((rule) => rule.selector)
    expect(blurred).toEqual([])
  })

  it('puts no gradient, mask or filter over the picture except the « Côté texte » veil the user chose', () => {
    const shaded = rules.filter((rule) => onLayer(rule) && /gradient|mask|blur|backdrop-filter/.test(rule.body)).map((rule) => rule.selector)
    expect(shaded.every((selector) => selector.includes('.veil-text'))).toBe(true)
  })

  it('has no automatic veil: no class, no custom property, no measured opacity', () => {
    expect(sidebarCss).not.toMatch(/veil-auto/)
    expect(sidebarSource).not.toMatch(/veil-auto|useColumnVeil|usesColumnVeil|column-veil|sidebar-veil/)
  })

  it('leaves over the picture the faint even scrim it always had, and the veil set by hand', () => {
    const layerOverlays = rules.filter((rule) => /::after/.test(rule.selector) && onLayer(rule)).map((rule) => rule.selector.replace(/\s+/g, ' '))
    expect(layerOverlays).toEqual([
      '.sidebar .sidebar-background::after, .sidebar .space-background::after',
      '.sidebar .sidebar-background.veil::after, .sidebar .space-background.veil::after',
      '.sidebar .sidebar-background.veil.veil-text::after, .sidebar .space-background.veil.veil-text::after'
    ])
    const scrim = rules.find((rule) => rule.selector.replace(/\s+/g, ' ') === '.sidebar .sidebar-background::after, .sidebar .space-background::after')
    expect(scrim?.body).toContain('background: color-mix(in srgb, var(--scrim) 20%, transparent);')
    expect(scrim?.body).not.toMatch(/inset: 0 8px/)
  })
})

// The layer of the picture is absolute (`z-index: 0`): it is painted over every child of the sidebar that is not positioned. The two buttons of a video
// (Pause / Lire, Toujours lire) were held above it by the blur of their pill alone, and went under the video when card 1763 removed that blur (card 1817).
describe('what stands on the picture of the sidebar (card 1817)', () => {
  const above = rules
    .filter((rule) => /position:\s*relative/.test(rule.body) && /z-index:\s*1\b/.test(rule.body))
    .flatMap((rule) => rule.selector.split(',').map((selector) => selector.trim()))

  it.each(['.toolbar', '.urlbar', '.favorites', '.scroll', '.media-players', '.bg-video-controls', '.footer'])('paints %s over the picture', (part) => {
    expect(above).toContain(`.sidebar ${part}`)
  })
})
