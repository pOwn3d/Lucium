// The card of a hovered tab reaches its view through the snapshot of the window: the host says what the card is (tab-card-host.ts), the snapshot
// carries it. Run on a stand-in of the window (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../blocking', () => ({ blockingService: () => ({ status: () => 'off', subscribe: () => () => {} }) }))
vi.mock('./extension-shims', () => ({ ExtensionShims: class {} }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const CARD = { tabId: 't1', entries: [], held: false, side: 'right', keyboard: false, menu: false }

function aWindow(tabCard: unknown) {
  const state = createInitialState({ now: 0, newId: () => 'x' })
  const fake = fakeBrowser({
    store: { get: () => state },
    mediaPlayers: [],
    peek: null,
    sidePanel: null,
    webPanel: null,
    toast: null,
    floatVisible: false,
    overlayRequest: null,
    find: null,
    tabCard
  })
  fake.self['saverOfSnapshot'] = () => ({})
  return fake
}

describe('what the snapshot says of the card of a tab', () => {
  it('is what the host of the card says: without it the view of the card draws nothing', () => {
    const card = { tabId: 't1', entries: [], held: false, side: 'right', keyboard: false, menu: false }
    const said = shell['snapshot']!.call(aWindow({ snapshot: () => ({ tabCard: card, tabCardDismissed: { count: 1 } }) }).self)
    expect(said).toMatchObject({ tabCard: card, tabCardDismissed: { count: 1 } })
  })

  it('is nothing in a window that has no card', () => {
    const said = shell['snapshot']!.call(aWindow(null).self)
    expect(said).not.toHaveProperty('tabCard')
  })
})

describe('the snapshot the view of the card is sent', () => {
  it('comes while the card is there, once more when it goes so that the view draws nothing, and not otherwise', () => {
    const sent: string[] = []
    const contents = (name: string) => ({ isDestroyed: () => false, send: () => void sent.push(name) })
    const snapshot = (tabCard?: unknown) => () => ({ toast: null, state: { settings: {} }, extensions: [], platform: 'darwin', ...(tabCard ? { tabCard } : {}) })
    const fake = fakeBrowser({
      publishListeners: [],
      snapshot: snapshot(CARD),
      win: { webContents: contents('window') },
      surfaces: new Map(),
      floating: { current: () => null },
      overlayRequest: null,
      messagesView: null,
      tabCard: null,
      tabCardShown: false,
      tabCardView: { current: () => ({ webContents: contents('card') }) },
      internalPages: { publish: vi.fn() }
    })
    const publish = (): string[] => {
      sent.length = 0
      shell['publishHere']!.call(fake.self)
      return [...sent]
    }
    expect(publish()).toEqual(['window', 'card'])
    fake.self['snapshot'] = snapshot()
    expect(publish()).toEqual(['window', 'card'])
    expect(publish()).toEqual(['window'])
  })
})
