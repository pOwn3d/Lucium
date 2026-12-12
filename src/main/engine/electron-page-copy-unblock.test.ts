// The style sheet that goes with copy, paste and right click: inserted by the engine, not written by the script of the page, so that a
// Content-Security-Policy of the site does not refuse it. The web contents are fakes (electron-page.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { NO_PAGE_TOOLS } from '@shared/page-tools'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('the selection given back to a page', () => {
  it('is a style sheet the engine inserts with the tool and takes out with it', async () => {
    const { page, wc } = await makePage()
    page.setPageTools({ ...NO_PAGE_TOOLS, copyUnblock: true })
    await vi.waitFor(() => expect(wc.insertCSS).toHaveBeenCalledTimes(1))
    expect(wc.insertCSS.mock.calls[0]![0]).toContain('user-select: text !important')
    expect(wc.removeInsertedCSS).not.toHaveBeenCalled()
    page.setPageTools(NO_PAGE_TOOLS)
    await vi.waitFor(() => expect(wc.removeInsertedCSS).toHaveBeenCalledWith('css-key'))
    expect(wc.insertCSS).toHaveBeenCalledTimes(1)
  })

  // Arriving from a site that is not listed: the shell arms the page at the commit of the navigation, and `dom-ready` installs the tools again.
  it('leaves no sheet behind when the document is ready after the tool was set, and it is then switched off', async () => {
    const { page, wc } = await makePage()
    let inserted = 0
    wc.insertCSS.mockImplementation(async () => `key${++inserted}`)
    page.setPageTools({ ...NO_PAGE_TOOLS, copyUnblock: true })
    await vi.waitFor(() => expect(wc.insertCSS).toHaveBeenCalledTimes(1))
    wc.emit('dom-ready')
    await vi.waitFor(() => expect(wc.insertCSS).toHaveBeenCalledTimes(2))
    page.setPageTools(NO_PAGE_TOOLS)
    await vi.waitFor(() => expect(wc.removeInsertedCSS.mock.calls).toEqual([['key1'], ['key2']]))
  })
})
