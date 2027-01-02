// ElectronPage.sendSizeAgain: the view is given another size and its own back, which is what makes the engine tell the page whether it is in full screen.

import { describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

describe('sizing a page again', () => {
  it('changes the height of its view and puts it back', async () => {
    const { page, view } = await makePage()
    page.show({ x: 10, y: 20, width: 800, height: 600 })
    Object.assign(view, { getBounds: () => ({ x: 10, y: 20, width: 800, height: 600 }) })
    view.setBounds.mockClear()
    page.sendSizeAgain()
    expect(view.setBounds.mock.calls).toEqual([[{ x: 10, y: 20, width: 800, height: 599 }], [{ x: 10, y: 20, width: 800, height: 600 }]])
  })

  it('leaves a page that is not on screen alone', async () => {
    const { page, view } = await makePage()
    page.sendSizeAgain()
    expect(view.setBounds).not.toHaveBeenCalled()
  })
})
