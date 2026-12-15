// What a page tells the shell for the bubble of a hovered link (SPEC § 6.2): the address of the link under the pointer, '' when it leaves it (Chromium's
// `update-target-url`), and where the page is in its window while it is attached. The web contents are fakes (electron-page.test-support.ts); what the
// shell does with them: shell/browser-layout.test.ts and shell/link-bubble.test.ts.

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('the link under the pointer of a page', () => {
  it('is told to the shell as Chromium gives it, and its leaving too', async () => {
    const hoverLink = vi.fn()
    const { wc } = await makePage({ events: { hoverLink } })
    wc.emit('update-target-url', {}, 'https://exemple.fr/article')
    wc.emit('update-target-url', {}, '')
    expect(hoverLink.mock.calls).toEqual([['https://exemple.fr/article'], ['']])
  })
})

describe('the place of a page in its window', () => {
  it('is where it was last shown while it is attached, and nothing once it is put away', async () => {
    const { page } = await makePage()
    expect(page.shownBounds()).toBeNull()
    page.show({ x: 200, y: 50, width: 900, height: 700 })
    expect(page.shownBounds()).toEqual({ x: 200, y: 50, width: 900, height: 700 })
    page.hide()
    expect(page.shownBounds()).toBeNull()
  })
})
