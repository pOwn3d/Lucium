// The commands the toolbar's « Mode lecture » and « Fenêtre flottante » send on the navigation channel (`Browser.nav`).

import { describe, expect, it, vi } from 'vitest'
import { createInitialState, reduce } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', async () => (await import('./ipc-fake.test-support')).fakeElectron())
vi.mock('electron-chrome-extensions/browser-action', () => ({ injectBrowserAction: () => {} }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const ctx = { now: 1, newId: () => 'tab-1' }
const state = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://example.org/' }, ctx)

function run(command: string, out: string | null = null) {
  const toggleReader = vi.fn(async () => undefined)
  const openCall = vi.fn(() => true)
  const floatingVideoTab = vi.fn()
  const fake = fakeBrowser({ followPaneFocus: () => undefined, activePage: () => ({}), store: { get: () => state }, toggleReader, openCall, floatingVideoTab, leader: { callWindow: { tab: () => out } }, floatActivePage: shell['floatActivePage'] })
  shell['nav']!.call(fake.self, command)
  return { toggleReader, openCall, floatingVideoTab }
}

describe('the commands of the toolbar', () => {
  it('toggles the reader of the page on screen', () => {
    expect(run('reader').toggleReader).toHaveBeenCalledTimes(1)
  })

  it('takes the page on screen to the floating window, or brings that window forward when it is already there', () => {
    const tabId = state.tabs[0]!.id
    expect(run('float').openCall).toHaveBeenCalledWith(tabId)
    const out = run('float', tabId)
    expect(out.floatingVideoTab).toHaveBeenCalledWith(tabId, 'show')
    expect(out.openCall).not.toHaveBeenCalled()
  })
})
