// « Differentiate without colour » reaches the interface through the snapshot of the window, and each window publishes when it changes (Browser.start).
// Run on a stand-in of the window (browser-fake.test-support.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'
import type { DifferentiateSource } from './system-differentiate'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../blocking', () => ({ blockingService: () => ({ status: () => 'off', subscribe: () => () => {} }) }))
vi.mock('./extension-shims', () => ({ ExtensionShims: class {} }))
const { Browser } = await import('./browser')
const { systemDifferentiate } = await import('./system-differentiate')
const shell = methodsOf(Browser.prototype)

let asked = false
let notify: (() => void) | null = null
const source: DifferentiateSource = { read: () => asked, watch: (refresh) => ((notify = refresh), () => undefined) }

afterEach(() => {
  systemDifferentiate().stop()
  asked = false
})

function aWindow() {
  const state = createInitialState({ now: 0, newId: () => 'x' })
  const fake = fakeBrowser({
    store: { get: () => state, subscribe: () => () => {} },
    mediaPlayers: [],
    peek: null,
    sidePanel: null,
    webPanel: null,
    toast: null,
    floatVisible: false,
    overlayRequest: null,
    find: null,
    group: new Set(),
    scopeGuards: new Map(),
    // What `stop` empties: a stand-in of each, so that it runs to its end.
    pages: new Map(),
    privatePages: new Map(),
    permissionAnswers: new Map(),
    permissionPages: new Map(),
    authAnswers: new Map(),
    certificateAnswers: new Map(),
    reviewAnswers: new Map(),
    dialogAnswers: new Map(),
    leaveAnswers: new Map(),
    passphraseAnswers: new Map(),
    dialogQueue: []
  })
  fake.self['saverOfSnapshot'] = () => ({})
  return fake
}

describe('what the snapshot says of « differentiate without colour »', () => {
  // Guard: without the field in the snapshot, the setting would never leave the main process.
  it('is that the system asks while it does, and nothing otherwise', () => {
    expect(shell['snapshot']!.call(aWindow().self)).not.toHaveProperty('differentiate')
    asked = true
    systemDifferentiate().start(source)
    expect(shell['snapshot']!.call(aWindow().self)).toMatchObject({ differentiate: true })
  })
})

describe('a window of the application', () => {
  // Guard: a change of the system setting reaches a window that is already open.
  it('publishes when the setting changes, and no more once it is stopped', () => {
    systemDifferentiate().start(source)
    const fake = aWindow()
    shell['start']!.call(fake.self)
    const published = () => fake.calls.filter((call) => call.name === 'publish').length
    const before = published()
    asked = true
    notify!()
    expect(published()).toBe(before + 1)
    shell['stop']!.call(fake.self)
    const after = published()
    asked = false
    notify!()
    expect(published()).toBe(after)
  })
})
