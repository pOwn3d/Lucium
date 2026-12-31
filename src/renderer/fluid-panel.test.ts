// The windows of their own shrink down to their minimum: their text follows the width of the window (container units) below the width they open at,
// and is exactly the text of tokens.css at that width or wider. The task manager also drops its least useful columns before its controls overlap.

import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import settingsCss from './settings.css?raw'
import taskManagerSource from './taskmanager.tsx?raw'
import tokensCss from './tokens.css?raw'
import wiringSource from '../main/shell/own-windows-wiring.ts?raw'

const rule = tokensCss.slice(tokensCss.indexOf('.fluid-panel {'))
/** The same arithmetic as the rule, for a container of `width` px and a nominal width. */
const shrink = (nominal: number, width: number) => Math.min(3, Math.max(0, (nominal - width) * 0.01))
const SIZES = { s: 12, m: 13, l: 15, xl: 17, '2xl': 22 } as const

describe('the fluid rule', () => {
  it('writes the sizes of tokens.css, so that a window at its nominal width is drawn as before', () => {
    for (const [name, px] of Object.entries(SIZES)) {
      expect(tokensCss, `--t-${name}`).toMatch(new RegExp(`^  --t-${name}: ${px}px;`, 'm'))
      expect(rule, `--t-${name}`).toContain(`--t-${name}: max(11px, calc(${px}px - var(--fp-shrink)));`)
    }
    expect(rule).toContain('--fp-shrink: clamp(0px, calc((var(--fp-nominal) - 100cqi) * 0.01), 3px);')
    expect(rule).toContain('container-type: inline-size;')
  })

  it('changes nothing at the nominal width or wider, and never goes under 11 px', () => {
    for (const nominal of [320, 400, 480, 720, 920]) {
      for (const width of [nominal, nominal + 1, nominal * 2]) for (const px of Object.values(SIZES)) expect(px - shrink(nominal, width)).toBe(px)
      for (const width of [0, 240, 360, 420, nominal - 50]) for (const px of Object.values(SIZES)) {
        const size = Math.max(11, px - shrink(nominal, width))
        expect(size).toBeGreaterThanOrEqual(11)
        expect(size).toBeLessThanOrEqual(px)
      }
    }
  })

  it('names the nominal width of every window that opens at another one than 720 px', () => {
    for (const w of [920, 480, 400, 320]) expect(tokensCss).toContain(`.fp-${w} { --fp-nominal: ${w}px; }`)
  })
})

/** Every page of src/renderer that is the root of a window, with either the class or the reason why not. */
const WINDOWS: Record<string, { fluid: true } | { why: string }> = {
  'settings.html': { fluid: true },
  'about.html': { fluid: true },
  'taskmanager.html': { why: 'the root of the page carries it: <div class="task-manager fluid-panel"> (taskmanager.tsx), as the table and the foot are the only content' },
  'extensions.html': { fluid: true },
  'call-window.html': { fluid: true },
  'floating-video.html': { fluid: true },
  'littlearc.html': { fluid: true },
  'index.html': { why: 'the main window: the sidebar and the page area are laid out by the shell, not by text sizes' },
  'overlay.html': { why: 'the layer over the main window: its panels (Retouches, Téléchargements, Historique, Archive, Notes, feuilles) are scaled as a whole by Browser.overlayZoom' },
  'drawn-menu.html': { why: 'a menu drawn at a fixed width by the shell' },
  'messages.html': { why: 'a transparent view as big as the stack of messages, sized by the shell' },
  'tab-card.html': { why: 'a card of fixed width beside the sidebar, sized by the shell' },
  'page-annotate-command.html': { why: 'a palette of fixed width opened over the page' },
  'window-share-command.html': { why: 'a sheet, then a palette, each of fixed width opened over the page' },
  'translate-text.html': { why: 'two text fields side by side that take the room of the window: what grows and shrinks is the field, the text keeps its size' },
  'window-share-view.html': { why: 'a transparent view of a shared window: it holds no text of the interface' }
}

describe('the windows of their own', () => {
  const pages = readdirSync(new URL('.', import.meta.url)).filter((name) => name.endsWith('.html')).sort()

  it('lists every page of the renderer: a new window must choose between the class and an exception', () => {
    expect(pages).toEqual(Object.keys(WINDOWS).sort())
  })

  for (const [name, entry] of Object.entries(WINDOWS)) {
    it(`${name}: ${'fluid' in entry ? 'carries fluid-panel on its body' : 'is an exception with its reason'}`, () => {
      const html = readFileSync(new URL(name, import.meta.url), 'utf8')
      if ('fluid' in entry) expect(html).toMatch(/<body class="[^"]*\bfluid-panel\b/)
      else {
        expect(entry.why.length).toBeGreaterThan(20)
        expect(html).not.toMatch(/<body class="[^"]*\bfluid-panel\b/)
      }
    })
  }
})

describe('the task manager in a narrow window', () => {
  it('is a size container and reads only the scale in its texts', () => {
    expect(taskManagerSource).toContain('task-manager fluid-panel')
    const rules = settingsCss.split('\n').filter((line) => /^\.task-(manager table|title|summary b|total|actions \.button)\b/.test(line))
    expect(rules.length).toBeGreaterThanOrEqual(5)
    for (const line of rules) expect(line, line).not.toMatch(/font-size: \d/)
  })

  it('hides the columns by container width, and marks them in the table', () => {
    expect(settingsCss).toMatch(/@container \(max-width: 560px\)[^]*\.col-pid \{ display: none; \}/)
    expect(settingsCss).toMatch(/@container \(max-width: 480px\)[^]*\.col-space \{ display: none; \}/)
    expect(taskManagerSource).toContain("narrow: 'col-pid'")
    expect(taskManagerSource).toContain('task-space col-space')
  })

  // Card 1852: at the smallest window the head and the foot took the whole height (no process listed) and the memory column was cut off.
  it('tightens its head and foot in a low window, so that processes stay listed', () => {
    const low = settingsCss.slice(settingsCss.indexOf('@media (max-height: 400px)'))
    expect(low).toMatch(/^@media \(max-height: 400px\)/)
    expect(low).toMatch(/\.task-title \{[^}]*position: absolute;[^}]*clip-path: inset\(50%\)/)
    expect(low).toMatch(/\.task-summary > div:not\(\.lu-segmented\) \{[^}]*display: flex/)
    expect(low).toMatch(/\.task-filter \{[^}]*flex: 1 1 120px/)
    expect(wiringSource).toContain('{ width: 760, height: 480, minWidth: 720, minHeight: 300 }')
  })

  // Planche TG01, at 720 px: the sentences of the foot (privacy, file, failure) have the whole width and are never cut.
  it('gives what the foot says a line of its own that wraps, and keeps the sizes of the planche', () => {
    expect(settingsCss).toMatch(/^\.task-total \{ flex: none; min-height: 48px; display: flex; flex-wrap: wrap;/m)
    expect(settingsCss).toMatch(/^\.task-message \{ flex: 1 1 100%;/m)
    expect(settingsCss).not.toMatch(/\.task-(note|message|total)[^{]*\{[^}]*(line-clamp|text-overflow|overflow: hidden|(?<!-)height:)/)
    expect(settingsCss).toMatch(/^\.task-manager table \{ width: 100%; border-collapse: collapse; font-size: var\(--t-m\); \}/m)
    expect(settingsCss).toMatch(/^\.task-manager th \{ text-align: left; font-size: var\(--t-s\);/m)
  })

  it('lets the name give way in a narrow window, so that the memory column is never cut off', () => {
    const narrow = settingsCss.slice(settingsCss.indexOf('@container (max-width: 560px)'), settingsCss.indexOf('@container (max-width: 480px)'))
    // The name gives way at every width, so the narrow rules only keep the cells on one line (the headers may wrap).
    expect(settingsCss).toMatch(/^\.task-manager \.name \{ width: 100%; max-width: 0;/m)
    expect(narrow).toContain('.task-manager td { white-space: nowrap; }')
  })
})
