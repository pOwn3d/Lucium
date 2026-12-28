// A popup asks about a link to another application as a tab does, and its own click is what a share of the screen needs.

import { describe, expect, it, vi } from 'vitest'
import { FakePageContents, FakePopupWindow, FakeWindow } from './electron-page.test-support'

const opened = vi.hoisted(() => vi.fn(async (_link: string) => undefined))
vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub({ shell: { openExternal: opened } }))

const { PopupWindows } = await import('./popup-windows')
const { HttpsUpgrades } = await import('./https-upgrade')

function popup() {
  const popups = new PopupWindows(new HttpsUpgrades(), () => 'allow')
  const ask = vi.fn(async () => true)
  popups.askAppLink = ask
  const owner = { key: 'tab-1', contents: new FakePageContents(), win: new FakeWindow(), events: { openWindow: vi.fn() }, scope: null }
  popups.watch(owner as never)
  const win = new FakePopupWindow(2)
  owner.contents.emit('did-create-window', win)
  return { popups, ask, contents: win.webContents }
}

const go = (contents: ReturnType<typeof popup>['contents'], url: string) => contents.emit('will-navigate', { preventDefault: () => undefined }, url)

describe('a link of a popup to another application', () => {
  it('is asked about, and opened on a yes', async () => {
    const { ask, contents } = popup()
    contents.emit('input-event', {}, { type: 'mouseDown' })
    go(contents, 'zoommtg://join/1')
    await vi.waitFor(() => expect(opened).toHaveBeenCalledWith('zoommtg://join/1'))
    expect(ask).toHaveBeenCalledWith(contents, 'zoommtg:', true)
  })

  it('without a click is asked once, and never for mail', async () => {
    const { ask, contents } = popup()
    go(contents, 'mailto:a@example.com')
    expect(ask).not.toHaveBeenCalled()
    go(contents, 'zoommtg://join/1')
    await new Promise((resolve) => setTimeout(resolve, 5))
    go(contents, 'zoommtg://join/2')
    expect(ask).toHaveBeenCalledTimes(1)
  })
})

describe('the click a popup needs to share the screen', () => {
  it('counts once, and only in a popup', () => {
    const { popups, contents } = popup()
    expect(popups.takeShareGesture(contents as never, Date.now())).toBe(false)
    contents.emit('input-event', {}, { type: 'mouseDown' })
    expect(popups.takeShareGesture(contents as never, Date.now())).toBe(true)
    expect(popups.takeShareGesture(contents as never, Date.now())).toBe(false)
    expect(popups.takeShareGesture(new FakePageContents() as never, Date.now())).toBe(false)
  })
})
