// ⌘P: the print sheet of Lucium, or the box of the system where the sheet has no place. The real methods of the class on a stand-in.

import { describe, expect, it, vi } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'
import { BrowserCommands } from './browser-commands'
import { methodsOf, overlayHost, showedPanel } from './browser-fake.test-support'
import { BrowserLayout } from './browser-layout'
import { BrowserOverlay } from './browser-overlay'

vi.mock('electron', () => new Proxy({} as Record<string | symbol, unknown>, { get: (target, prop) => (prop in target ? target[prop] : {}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)
const sheet: OverlayRequest = { panel: 'print', request: { id: 'print-1', printers: [], backgrounds: true, margins: 'normal', mac: true } }

function stand(patch: { pdf?: boolean; opened?: boolean | Error } = {}) {
  const page = { id: 'p1', print: vi.fn(), showsPdfViewer: () => patch.pdf ?? false }
  const open = vi.fn(async () => {
    if (patch.opened instanceof Error) throw patch.opened
    return patch.opened ?? true
  })
  const browser = Object.create(BrowserCommands.prototype) as { printPage(): void }
  Object.assign(browser, { followPaneFocus: () => {}, activePage: () => page, printSheet: { open } })
  return { browser, page, open }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('⌘P', () => {
  it('opens the print sheet, and not the box of the system', async () => {
    const { browser, page, open } = stand()
    browser.printPage()
    await settled()
    expect(open).toHaveBeenCalled()
    expect(page.print).not.toHaveBeenCalled()
  })

  it('keeps the box of the system for a PDF', () => {
    const { browser, page, open } = stand({ pdf: true })
    browser.printPage()
    expect(page.print).toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
  })

  it('keeps it where the sheet cannot be shown', async () => {
    const { browser, page } = stand({ opened: false })
    browser.printPage()
    await settled()
    expect(page.print).toHaveBeenCalled()
  })

  it('keeps it, and logs, when the sheet fails to open', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { browser, page } = stand({ opened: new Error('boom') })
    browser.printPage()
    await settled()
    expect(page.print).toHaveBeenCalled()
    expect(error).toHaveBeenCalledWith(expect.stringContaining('p1'), expect.any(Error))
    error.mockRestore()
  })
})

describe('the panel of the print sheet in the window', () => {
  it('ends the sheet when it is closed', () => {
    const end = vi.fn()
    const browser = Object.create(BrowserOverlay.prototype) as { closeOverlay(refocus: boolean): void }
    Object.assign(browser, {
      overlayRequest: { panel: 'print' }, printSheet: { end }, overlay: { webContents: { isDestroyed: () => true } }, win: { contentView: { removeChildView: () => {} } },
      dropThemePreview: () => {}, parkOffScreenQuestions: () => {}, openArcGuideAfterImport: () => false,
      permissionQueue: [], authQueue: [], certificateQueue: [], dialogQueue: [], reviewQueue: [], passphraseQueue: []
    })
    browser.closeOverlay(false)
    expect(end).toHaveBeenCalledTimes(1)
  })

  it('stacks the preview above the sheet, at its place, only while that sheet is open', () => {
    const view = { setBounds: vi.fn() }
    const bounds = { x: 1, y: 2, width: 3, height: 4 }
    const lay = (panel: string, shown: unknown) => {
      const onTop: unknown[] = []
      const browser = Object.create(BrowserLayout.prototype) as { layoutPrintPreview(onTop: unknown[]): void }
      Object.assign(browser, { overlayRequest: { panel }, printSheet: { view: () => shown } })
      browser.layoutPrintPreview(onTop)
      return onTop
    }
    expect(lay('print', { view, bounds })).toEqual([view])
    expect(view.setBounds).toHaveBeenCalledWith(bounds)
    expect(lay('print', null)).toEqual([])
    expect(lay('ask', { view, bounds })).toEqual([])
  })

  it('has its preview laid above the layer of panels by the layout of the window', () => {
    const view = { setBounds: vi.fn() }
    const overlay = { setBounds: vi.fn() }
    const stage = { x: 0, y: 0, width: 800, height: 600 }
    const stackOnTop = vi.fn()
    const fake = overlayHost({}, {
      overlayRequest: sheet, overlay, stackOnTop, overlayBounds: () => stage, printSheet: { view: () => ({ view, bounds: stage }) }, layoutPrintPreview: shell['layoutPrintPreview'],
      k: () => 1, frame: () => ({ stage, panel: stage }), pageStage: () => stage, activePage: () => undefined, sidePanel: null, webPanel: null, fullscreenTab: null, pages: new Map(), floatVisible: false
    })
    shell['layout']!.call(fake.self)
    expect(stackOnTop.mock.calls[0]?.[0]).toEqual([overlay, view])
  })

  it('ends the sheet when another panel takes its place, and not when it is shown again', () => {
    const openOver = (next: OverlayRequest) => {
      const end = vi.fn()
      shell['openOverlay']!.call(overlayHost({}, { overlayRequest: sheet, printSheet: { end } }).self, next)
      return end
    }
    expect(openOver({ panel: 'discover' })).toHaveBeenCalledTimes(1)
    expect(openOver(sheet)).not.toHaveBeenCalled()
  })

  it('opens in a private window too', () => {
    const fake = overlayHost({}, { isPrivate: () => true })
    shell['openOverlay']!.call(fake.self, sheet)
    expect(showedPanel(fake, 'print')).toBe(true)
  })
})
