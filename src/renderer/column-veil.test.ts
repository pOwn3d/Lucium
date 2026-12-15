// The veil under the text of the sidebar (spec § 15.3) is wired to the drawing: the layer of the background asks for it (Sidebar.tsx, column-veil.ts), the
// stylesheet reads what it measured, and the window gives the tokens of the colour of its space (App.tsx). The sheet and the sources are read for what they
// declare; the measure itself needs a real picture and a real window (the engine checks), the arithmetic is in shared/sidebar-veil.test.ts.

import { describe, expect, it } from 'vitest'
import appSource from './App.tsx?raw'
import sidebarCss from './sidebar.css?raw'
import sidebarSource from './Sidebar.tsx?raw'
import veilSource from './column-veil.ts?raw'

/** The declarations of the first rule whose selector list holds `selector` (a plain string search: the sheet has no nested rules here). */
const rule = (selector: string): string => {
  const at = sidebarCss.indexOf(`${selector} {`)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return sidebarCss.slice(at, sidebarCss.indexOf('}', at))
}

describe('the veil of § 15.3 in the stylesheet of the sidebar', () => {
  it('is the tinted colour at the measured opacity, blurred and re-saturated behind it, with the picture bare in 8 px at each side', () => {
    const veil = rule('.sidebar .sidebar-background.veil-auto::after, .sidebar .space-background.veil-auto::after')
    expect(veil).toContain('inset: 0 8px;')
    expect(veil).toContain('color-mix(in srgb, var(--veil-auto-color) var(--veil-auto-opacity), transparent)')
    expect(veil).toContain('backdrop-filter: blur(var(--veil-auto-blur)) saturate(var(--veil-auto-saturate))')
  })

  it('fades out under the last row of the list, so the empty part of the column keeps the picture (card 1728)', () => {
    const veil = rule('.sidebar .sidebar-background.veil-auto::after, .sidebar .space-background.veil-auto::after')
    expect(veil).toContain('mask-image: linear-gradient(to bottom, currentcolor calc(var(--veil-auto-reach) - 24px), transparent var(--veil-auto-reach))')
    expect(veil).toContain('-webkit-mask-image: linear-gradient(to bottom, currentcolor calc(var(--veil-auto-reach) - 24px), transparent var(--veil-auto-reach))')
  })

  it('stands at 92 %, 14 px, `--fenetre` and the whole column before the first measure, which is what the pure code gives without one', () => {
    expect(rule('.sidebar .sidebar-background.veil-auto, .sidebar .space-background.veil-auto')).toContain('--veil-auto-opacity: 92%; --veil-auto-blur: 14px; --veil-auto-color: var(--fenetre); --veil-auto-saturate: 1.5; --veil-auto-reach: 100%;')
  })

  it('has the text of the list read `--texte` over it, and not the ink worked out for the gradient of the space', () => {
    const text = rule('.sidebar:has(.sidebar-background.veil-auto)')
    for (const name of ['--text-on-space', '--sb-text', '--sb-dim', '--sb-glyph']) expect(text, name).toMatch(new RegExp(`${name}: var\\(--texte\\);`))
  })

  it('leaves the veil of the Fond panel as it was for a look set by hand', () => {
    expect(sidebarCss).toContain('.sidebar .sidebar-background.veil::after, .sidebar .space-background.veil::after { background: color-mix(in srgb, var(--veil-color, var(--veil-dark)) var(--veil, 70%), transparent); }')
  })
})

describe('the veil in the drawing', () => {
  it('is asked by the layer of the background of a space, for the backgrounds that get it, and replaces the hand veil classes there', () => {
    expect(sidebarSource).toContain('useColumnVeil(layer, enabled && usesColumnVeil(background)')
    expect(sidebarSource).toContain("${columnVeil ? 'veil-auto' : ''}")
    // The classes of the hand veil are those of a layer without the new one.
    expect(sidebarSource).toContain('const handVeil = columnVeil === null && !!background.veilColor')
    expect(sidebarSource).toContain('forceReduceTransparency={state.settings.forceReduceTransparency}')
  })

  it('measures at each picture and at most once a second for a video, and keeps the strongest veil when it cannot read the zone', () => {
    expect(veilSource).toContain("media.addEventListener('load', measure)")
    expect(veilSource).toContain('shouldMeasureVideo(lastMeasuredAt, performance.now())')
    expect(veilSource).toContain('console.warn(')
    expect(veilSource).toContain('setZone(null)')
  })

  it('follows « Réduire la transparence »: the system query, and the switch of the Réglages', () => {
    expect(veilSource).toContain('(prefers-reduced-transparency: reduce)')
    expect(veilSource).toContain('useSystemReducedTransparency() || forceReduceTransparency')
  })

  it('gives the veil the colour of the space and reads where the list ends, again when the list or the layer changes size', () => {
    expect(sidebarSource).toContain('espace: spaceGround(space.theme, appearance)')
    expect(veilSource).toContain("closest('.sidebar')?.querySelector('.scroll-content')")
    expect(veilSource).toContain('new ResizeObserver(read)')
    expect(veilSource).toContain('veilVars(sidebarVeil(zone, { texte: roles.texte, fenetre: roles.fenetre, espace: roles.espace }, reduce), reach)')
  })

  it('has the window give the four tokens of the colour of its space, whatever the theme', () => {
    expect(appSource).toContain('...spaceColorVars(space.theme, appearance)')
  })
})
