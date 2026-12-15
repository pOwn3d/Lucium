import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAGE_CENTRED_PANELS } from '../../shared/frame-layout'

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')

// The sheets and dialogs are drawn by the layer that covers the window; only the main process knows where the page area is, so it hands it over with the request.
describe('sheets and dialogs centred on the page area', () => {
  it('gives the page insets to the panels drawn with the shared Sheet or Dialog, never in full screen', () => {
    const source = read('./browser-overlay.ts')
    expect(source).toContain('PAGE_CENTRED_PANELS.has(request.panel) && !this.fullscreenTab')
    expect(source).toContain('request = { ...request, page: this.pageInsetsCss() }')
  })
  it('leaves the anchored editors, the popovers and the legacy sheets where they are', () => {
    for (const panel of ['tab', 'favorite', 'windowname', 'autoreload', 'workview', 'site', 'downloads', 'plus', 'commandbar', 'shortcut']) expect(PAGE_CENTRED_PANELS.has(panel)).toBe(false)
    for (const panel of ['leave', 'dialog', 'sitedata', 'cookies', 'share', 'passwords']) expect(PAGE_CENTRED_PANELS.has(panel)).toBe(true)
  })
  it('keeps every panel of the set, so that none can be dropped unnoticed', () => {
    const expected = [
      'shortcuts', 'import', 'firstlaunch', 'space', 'spacecreate', 'tidy', 'deadtabs', 'sitedata', 'cookies', 'readlater', 'welcome', 'arcguide', 'restore', 'problemreport',
      'notices', 'newerdata', 'updateoffer', 'qr', 'json', 'livefolder', 'foldericon', 'translate', 'share', 'dialog', 'leave', 'passphrase', 'extreview', 'passwords'
    ]
    expect([...PAGE_CENTRED_PANELS].sort()).toEqual([...expected].sort())
  })
  it('reads them in the layer and sets them for the style of the shared surfaces', () => {
    expect(read('../../renderer/OverlayHost.tsx')).toContain("root.setProperty('--page-l', `${request?.page?.left ?? 0}px`)")
    expect(read('../../renderer/OverlayHost.tsx')).toContain("root.setProperty('--page-r', `${request?.page?.right ?? 0}px`)")
    const css = read('../../renderer/ui/ui.css')
    expect(css).toMatch(/\.lu-scrim \{[^}]*padding: 0 var\(--page-r, 0px\) 0 var\(--page-l, 0px\)/)
    expect(css).toMatch(/\.backdrop:has\(> \.lu-scrim\) \{[^}]*padding: 0 var\(--page-r, 0px\) 0 var\(--page-l, 0px\)/)
    expect(css).toMatch(/\.lu-sheet \{[^}]*max-width: calc\(100vw - var\(--page-l, 0px\) - var\(--page-r, 0px\) - var\(--e-6\)\)/)
    expect(css).toMatch(/\.lu-dialog \{[^}]*max-width: calc\(100vw - var\(--page-l, 0px\) - var\(--page-r, 0px\) - var\(--e-6\)\)/)
  })
})
