// The surfaces in a small window or a narrow bar (a small screen, a high « Taille de l’interface »): nothing that can be pressed is past an edge or under
// something else. No layout runs in a test: these read the rules that hold it, checked by measures in a headless browser.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sheet = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8')
/** The body of the `@container <name> (max-width: N px)` block of a sheet. */
const under = (css: string, width: number, name = 'toolbar'): string => {
  const start = css.indexOf(`@container ${name} (max-width: ${width}px)`)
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
    expect(css).toContain('.page-toolbar { container: toolbar / inline-size; }')
    // A button moved to the other side of the address gives way at the same width.
    expect(under(css, 260)).toContain('.tb-right .tb-reload, .tb-right .tb-purge { display: none; }')
    expect(under(css, 190)).toContain('.tb-address-inner .tb-control:not([data-insecure]) { display: none; }')
    expect(under(css, 260)).toContain('.tb-left .tb-forward, .tb-left .tb-reload, .tb-left .tb-purge { display: none; }')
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
  it('gives the edge that resizes it the widest width the window draws, so that a key never writes a narrowed width over the choice', () => {
    expect(sheet('./Sidebar.tsx')).toContain('max={drawnSidebarWidth(SIDEBAR_WIDTH_MAX, window.innerWidth, pageMargin(state.settings))}')
  })

  it('is drawn narrowed wherever its width is read, and placed narrowed by the shell, from the same rule', () => {
    expect(sheet('./App.tsx')).toContain('const sidebarWidth = useSidebarWidth(state.settings.sidebarWidth, FLOATING, pageMargin(state.settings))')
    expect(sheet('./Sidebar.tsx')).toContain('const sidebarWidth = useSidebarWidth(state.settings.sidebarWidth, FLOATING, pageMargin(state.settings))')
    // The setting itself is read nowhere else: every other use takes the drawn width.
    for (const file of ['./App.tsx', './Sidebar.tsx']) expect(sheet(file).match(/settings\.sidebarWidth/g), file).toHaveLength(1)
    expect(sheet('./OverlayHost.tsx')).toContain('drawnSidebarWidth(settings.sidebarWidth, window.innerWidth, pageMargin(settings))')
    expect(sheet('../main/shell/browser-layout.ts')).toContain('floatingBox({ width: window.width, height: window.height, sidebarWidth: drawnSidebarWidth(settings.sidebarWidth, window.width / k, pageMargin(settings))')
  })
})

describe('a page that is not safe in a narrow address field', () => {
  const sheetText = sheet('./toolbar.css')

  // The field, not the bar: the menu button, the buttons of the system and the pinned extensions narrow it in a bar of the same width.
  it('gives the room of the words « Non sécurisé » to the host and « Copier l’adresse », from the width of the field itself, the words still read', () => {
    expect(sheetText).toContain('.tb-address { container: address / inline-size; }')
    const css = under(sheetText, 280, 'address')
    expect(css).toMatch(/\.tb-address-inner \{ position: relative; \}/)
    expect(css).toMatch(/\.tb-address-inner \.tb-insecure \{ position: absolute; [^}]*clip-path: inset\(50%\); \}/)
    expect(sheetText).not.toMatch(/\.tb-insecure \{[^}]*display: none/)
    // The mask of a private page gives up its words earlier: with them, the field of 281 px would have no room for the host.
    expect(under(sheetText, 360, 'address')).toContain('.tb-address-inner .tb-chip { gap: 0; padding: 0 var(--e-1); font-size: 0; }')
  })

  it('drops « Copier l’adresse » from a field too narrow to hold it, rather than leave it under the next button', () => {
    expect(under(sheetText, 110, 'address')).toContain('.tb-address-inner .tb-link { display: none; }')
    expect(under(sheetText, 150, 'address')).toContain('.tb-address-inner:has(.tb-zoom) .tb-link { display: none; }')
  })

  it('keeps its warning sign in a narrow bar', () => {
    expect(under(sheetText, 340)).toContain('.tb-address-inner .tb-conn.lock,')
    expect(under(sheetText, 340)).not.toMatch(/\.tb-conn[,\s]*[{,]/)
  })
})
