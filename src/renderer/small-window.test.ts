// The surfaces in a small window or a narrow bar (a small screen, a high « Taille de l’interface »): nothing that can be pressed is past an edge or under
// something else. No layout runs in a test: these read the rules that hold it, checked by measures in a headless browser.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sheet = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8')
/** The body of the `@container (max-width: N px)` block of a sheet. */
const under = (css: string, width: number): string => {
  const start = css.indexOf(`@container (max-width: ${width}px)`)
  return start < 0 ? '' : css.slice(start, css.indexOf('\n}', start))
}

describe('a dialog in a short window', () => {
  const css = sheet('./ui/ui.css')

  it('is never taller than the room under it, scrolls, and keeps its buttons at its foot', () => {
    expect(css).toMatch(/\.lu-scrim > \.lu-dialog \{ max-height: calc\(100vh - [^}]*overflow-y: auto; \}/)
    expect(css).toMatch(/\.lu-scrim > \.lu-dialog > footer \{ position: sticky;/)
  })
})

describe('a narrow toolbar', () => {
  const css = sheet('./toolbar.css')

  it('is measured itself, and gives up the buttons that have a shortcut before « Extensions » and « Plus d’actions »', () => {
    expect(css).toContain('.page-toolbar { container-type: inline-size; }')
    expect(under(css, 260)).toContain('.tb-left .tb-forward, .tb-left .tb-reload { display: none; }')
    expect(css).not.toMatch(/\.tb-(extensions|more)[^{]*\{ display: none/)
    const bar = sheet('./Toolbar.tsx')
    expect(bar).toContain('tb-button tb-forward')
    expect(bar).toContain('tb-button tb-reload')
  })
})

describe('a narrow pane of a split view', () => {
  it('clips its address to its field, so that it never runs over the buttons of the bar', () => {
    expect(sheet('./pane-bar.css')).toMatch(/\.pb-address \{[^}]*overflow: hidden;/)
  })

  it('shrinks its buttons before any of them runs over the next pane, without taking one away', () => {
    expect(sheet('./pane-bar.css')).toContain('.pane-bar .pb-button { flex: 0 1 auto; min-width: 0; }')
  })
})

describe('the bubble of a split view', () => {
  it('scrolls in a narrow page area instead of running out of both its sides', () => {
    expect(sheet('./split-bar.css')).toMatch(/\.split-bar \{[^}]*max-width: 100%; overflow-x: auto;/)
  })
})

describe('the task manager on an ultra-wide screen', () => {
  it('keeps its table to a width the eye follows', () => {
    expect(sheet('./settings.css')).toContain('.task-manager table { max-width: 1200px; margin: 0 auto; }')
  })
})

describe('a panel docked in a small window', () => {
  it('is drawn narrowed by the interface and placed narrowed by the shell, from the same rule', () => {
    expect(sheet('./App.tsx')).toContain('const panelWidth = shownPanelWidth({ wanted: state.settings.sidePanelWidth')
    expect(sheet('../main/shell/browser-layout.ts')).toContain('scaled(shownPanelWidth({ wanted: dock')
  })
})

describe('a wide sidebar in a small window', () => {
  it('is drawn narrowed wherever its width is read, and placed narrowed by the shell, from the same rule', () => {
    expect(sheet('./App.tsx')).toContain('const sidebarWidth = useSidebarWidth(state.settings.sidebarWidth, FLOATING)')
    expect(sheet('./Sidebar.tsx')).toContain('const sidebarWidth = useSidebarWidth(state.settings.sidebarWidth, FLOATING)')
    // The setting itself is read nowhere else: every other use takes the drawn width.
    for (const file of ['./App.tsx', './Sidebar.tsx']) expect(sheet(file).match(/settings\.sidebarWidth/g), file).toHaveLength(1)
    expect(sheet('./OverlayHost.tsx')).toContain('drawnSidebarWidth(settings.sidebarWidth, window.innerWidth)')
    expect(sheet('../main/shell/browser-layout.ts')).toContain('floatingBox({ width: window.width, height: window.height, sidebarWidth: drawnSidebarWidth(settings.sidebarWidth, window.width / k)')
  })
})

describe('a page that is not safe in a narrow toolbar', () => {
  const css = under(sheet('./toolbar.css'), 340)

  it('keeps its warning and gives the room of the words « Non sécurisé » to the host, the words still read', () => {
    expect(css).toContain('.tb-address-inner .tb-conn.lock,')
    expect(css).not.toMatch(/\.tb-conn[,\s]*[{,]/)
    expect(css).toMatch(/\.tb-address-inner \.tb-insecure \{ position: absolute; [^}]*clip-path: inset\(50%\); \}/)
    expect(css).not.toMatch(/\.tb-insecure \{[^}]*display: none/)
  })
})
