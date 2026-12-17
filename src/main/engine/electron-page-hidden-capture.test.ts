// What an extension asks (chrome.debugger) of a tab that is not on screen. A view taken out of the window draws no frame: an input event never
// answers (seen by the engine checks on the three systems), nor, off macOS, a screenshot. The view is put back under what the window shows for the
// time of the command.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const platform = process.platform
const on = (name: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value: name, configurable: true })
afterEach(() => on(platform))

async function attachedPage() {
  const made = await makePage()
  const contentView = { addChildView: vi.fn(), removeChildView: vi.fn() }
  Object.assign(made.win, { contentView })
  made.page.debugAttach('1.3', () => undefined, () => undefined, () => true)
  return { ...made, contentView }
}

describe('a screenshot of a tab that is not on screen, asked by an extension', () => {
  it.each(['linux', 'win32'] as const)('has the view under what the window shows while the shot is taken (%s)', async (name) => {
    on(name)
    const { page, wc, view, contentView } = await attachedPage()
    let during: number[] = []
    wc.debugger.sendCommand = async () => {
      during = [contentView.addChildView.mock.calls.length, contentView.removeChildView.mock.calls.length]
      return { data: 'png' }
    }
    await expect(page.debugSend('Page.captureScreenshot', {})).resolves.toEqual({ data: 'png' })
    expect(during).toEqual([1, 0])
    expect(contentView.addChildView).toHaveBeenCalledWith(view, 0)
    expect(contentView.removeChildView).toHaveBeenCalledWith(view)
  })

  it('takes the view out again when the command fails, once for two shots at the same time', async () => {
    on('linux')
    const { page, wc, contentView } = await attachedPage()
    wc.debugger.sendCommand = async () => Promise.reject(new Error('no frame'))
    await Promise.all([page.debugSend('Page.captureScreenshot', {}), page.debugSend('Page.captureScreenshot', {})].map((shot) => expect(shot).rejects.toThrow('no frame')))
    expect(contentView.addChildView).toHaveBeenCalledTimes(1)
    expect(contentView.removeChildView).toHaveBeenCalledTimes(1)
  })

  it.each(['darwin', 'linux', 'win32'] as const)('has it there while an input event is dispatched too, and not counted as hidden (%s)', async (name) => {
    on(name)
    const { page, wc, view, contentView } = await attachedPage()
    let throttled: boolean | undefined
    wc.debugger.sendCommand = async () => {
      throttled = wc.getBackgroundThrottling()
      return {}
    }
    await page.debugSend('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
    expect(throttled).toBe(false)
    expect(wc.getBackgroundThrottling()).toBe(true)
    expect(contentView.addChildView).toHaveBeenCalledWith(view, 0)
    expect(contentView.removeChildView).toHaveBeenCalledWith(view)
  })

  it('leaves the view where it is for a screenshot on macOS, for another command, and for a page on screen', async () => {
    on('darwin')
    const mac = await attachedPage()
    await mac.page.debugSend('Page.captureScreenshot', {})
    on('linux')
    const other = await attachedPage()
    await other.page.debugSend('Runtime.evaluate', {})
    const shown = await attachedPage()
    shown.page.show({ x: 0, y: 0, width: 10, height: 10 })
    await shown.page.debugSend('Page.captureScreenshot', {})
    expect(mac.contentView.addChildView).not.toHaveBeenCalled()
    expect(other.contentView.addChildView).not.toHaveBeenCalled()
    expect(shown.contentView.addChildView).toHaveBeenCalledTimes(1)
    expect(shown.contentView.removeChildView).not.toHaveBeenCalled()
  })
})
