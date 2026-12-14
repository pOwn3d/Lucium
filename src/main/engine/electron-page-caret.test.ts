// What a page of the engine is told of caret browsing, and of a new stroke length of the mouse gestures. The web contents are fakes
// (electron-page.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { NO_PAGE_TOOLS } from '@shared/page-tools'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('caret browsing of a page', () => {
  it('is never touched while it stays off, and is told once of each change', async () => {
    const { page, wc } = await makePage()
    const set = vi.fn()
    Object.assign(wc, { setCaretBrowsingEnabled: set })
    page.setCaretBrowsing!(false)
    expect(set).not.toHaveBeenCalled()
    page.setCaretBrowsing!(true)
    page.setCaretBrowsing!(true)
    page.setCaretBrowsing!(false)
    expect(set.mock.calls).toEqual([[true], [false]])
  })
})

describe('the stroke length of the gestures in a page', () => {
  it('is given to the script, and again when only it changed', async () => {
    const { page, wc } = await makePage()
    const ran = () => (wc.executeJavaScriptInIsolatedWorld.mock.calls as unknown as [number, { code: string }[]][]).map(([, [script]]) => script!.code).filter((code) => code.includes('mouseGestures'))
    page.setPageTools({ ...NO_PAGE_TOOLS, mouseGestures: true, gestureStep: 40 })
    page.setPageTools({ ...NO_PAGE_TOOLS, mouseGestures: true, gestureStep: 48 })
    page.setPageTools({ ...NO_PAGE_TOOLS, mouseGestures: true })
    expect(ran().map((code) => /let minStroke = (\d+);/.exec(code)![1])).toEqual(['40', '48', '24'])
  })
})
