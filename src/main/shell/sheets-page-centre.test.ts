import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NOT_PAGE_CENTRED_PANELS, PAGE_CENTRED_PANELS } from '../../shared/frame-layout'
import { PANEL_PLACEMENT } from '../../shared/panel-scale'

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

// The sheets and dialogs are drawn by the layer that covers the window; only the main process knows where the page area is, so it hands it over with the request.
describe('sheets and dialogs centred on the page area', () => {
  it('gives the page insets to the panels drawn with the shared Sheet or Dialog, never in full screen', () => {
    const source = read('./browser-overlay.ts')
    expect(source).toContain('PAGE_CENTRED_PANELS.has(request.panel) && !this.fullscreenTab')
    expect(source).toContain('request = { ...request, page: this.pageInsetsCss(request) }')
  })
  it('centres every shared sheet on the page, the editors that can hang from an anchor and the « what is new » sheet included', () => {
    for (const panel of ['whatsnew', 'workview', 'workviews', 'windowname', 'autoreload', 'tab', 'favorite', 'leave', 'dialog', 'sitedata', 'cookies', 'share', 'passwords']) expect(PAGE_CENTRED_PANELS.has(panel)).toBe(true)
  })
  it('leaves out the panels that hang from a button and the centred ones still on the old frame', () => {
    for (const panel of ['site', 'downloads', 'plus', 'commandbar', 'shortcut', 'tabgrid']) expect(PAGE_CENTRED_PANELS.has(panel)).toBe(false)
  })
  it('centres the lists and the library on the page area too, as the sheets (SPEC § 19.6)', () => {
    for (const panel of ['filelibrary', 'archive', 'history', 'spaces', 'sessions', 'bookmarks', 'notes', 'discover']) expect(PAGE_CENTRED_PANELS.has(panel), panel).toBe(true)
  })
  it('names every centred panel, in the set or in the table of the exceptions, so that none is forgotten', () => {
    const centred = Object.entries(PANEL_PLACEMENT).filter(([, placement]) => placement === 'centred').map(([panel]) => panel)
    for (const panel of centred) expect(PAGE_CENTRED_PANELS.has(panel) !== (panel in NOT_PAGE_CENTRED_PANELS), panel).toBe(true)
    // An exception is a centred panel, and a panel that hangs from a button is in neither.
    for (const panel of Object.keys(NOT_PAGE_CENTRED_PANELS)) expect(centred, panel).toContain(panel)
    for (const panel of PAGE_CENTRED_PANELS) expect(PANEL_PLACEMENT[panel as keyof typeof PANEL_PLACEMENT], panel).toBe('centred')
  })
  it('keeps every panel of the set, so that none can be dropped unnoticed', () => {
    const expected = [
      'shortcuts', 'import', 'firstlaunch', 'landmarks', 'space', 'spacecreate', 'tidy', 'deadtabs', 'sitedata', 'cookies', 'readlater', 'arcguide', 'restore', 'problemreport',
      'notices', 'newerdata', 'updateoffer', 'qr', 'json', 'certificate', 'clientcert', 'livefolder', 'foldericon', 'translate', 'share', 'dialog', 'leave', 'ask', 'passphrase', 'extreview', 'passwords',
      'whatsnew', 'workview', 'workviews', 'windowname', 'autoreload', 'tab', 'favorite', 'toolbarlayout',
      'filelibrary', 'archive', 'history', 'spaces', 'sessions', 'bookmarks', 'notes', 'discover', 'syncconflict', 'fileoffer', 'translateimage',
      // The sign-in of a proxy veils the window, its sheet centred on the page.
      'auth', 'print', 'launchchoices'
    ]
    expect([...PAGE_CENTRED_PANELS].sort()).toEqual([...expected].sort())
  })
  it('does not keep a panel in the exceptions once its file draws the shared Sheet or Dialog', () => {
    // The panels that have a file of their own: a list or a form on the old frame never renders the shared surfaces.
    const files: Record<string, string> = { tabgrid: 'TabGrid', shortcut: 'ShortcutSheet' }
    for (const [panel, file] of Object.entries(files)) {
      expect(panel in NOT_PAGE_CENTRED_PANELS, panel).toBe(true)
      expect(read(`../../renderer/${file}.tsx`), file).not.toMatch(/<(?:Sheet|SheetFrame|Dialog)\b/)
    }
  })
  it('reads them in the layer and sets them for the style of the shared surfaces', () => {
    expect(read('../../renderer/OverlayHost.tsx')).toContain("root.setProperty('--page-l', `${request?.page?.left ?? 0}px`)")
    expect(read('../../renderer/OverlayHost.tsx')).toContain("root.setProperty('--page-r', `${request?.page?.right ?? 0}px`)")
    expect(read('../../renderer/OverlayHost.tsx')).toContain("root.setProperty('--page-t', `${request?.page?.top ?? 0}px`)")
    const css = read('../../renderer/ui/ui.css')
    expect(read('../../renderer/styles.css')).toMatch(/\.backdrop \{[^}]*padding: 12vh var\(--page-r, 0px\) 0 var\(--page-l, 0px\)/)
    expect(css).toMatch(/\.lu-scrim \{[^}]*padding: calc\(var\(--page-t, 0px\) \+ var\(--e-5\)\) var\(--page-r, 0px\) 0 var\(--page-l, 0px\)/)
    expect(css).toMatch(/\.backdrop:has\(> \.lu-scrim\), \.backdrop:has\(> \.lp\) \{[^}]*padding: calc\(var\(--page-t, 0px\) \+ var\(--e-5\)\) var\(--page-r, 0px\) 0 var\(--page-l, 0px\)/)
    expect(css).toMatch(/\.lu-sheet \{[^}]*max-width: calc\(100vw - var\(--page-l, 0px\) - var\(--page-r, 0px\) - var\(--e-6\)\)/)
    expect(css).toMatch(/\.lu-dialog \{[^}]*max-width: calc\(100vw - var\(--page-l, 0px\) - var\(--page-r, 0px\) - var\(--e-6\)\)/)
  })
})
