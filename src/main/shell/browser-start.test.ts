// What `Browser.start` sets up for a window depends on its kind: the main window holds the engine hooks and the services of the application, a
// private window and a second window over the same tabs do not. `start` runs here on a stand-in (browser-fake.test-support.ts): the engine, the
// window and the views are recorders, the gates are counted.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

// The shell reaches Electron only when a method runs. The blocking service and the shims of the extensions are made from Electron's paths and
// events: here they are inert, as their own tests run them (blocking/service.test.ts, extension-shims*.test.ts).
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../blocking', () => ({ blockingService: () => ({ subscribe: () => () => {} }) }))
vi.mock('./extension-shims', () => ({ ExtensionShims: class {} }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

type Kind = 'main' | 'private' | 'secondary'

function start(kind: Kind) {
  const gates: string[] = []
  const features = new Map<string, { start: () => unknown }>()
  const state = createInitialState({ now: 0, newId: () => 'x' })
  const fake = fakeBrowser({
    isPrivate: () => kind === 'private',
    isSecondary: () => kind === 'secondary',
    gates: { gate: (id: string, feature: { start: () => unknown }) => void (gates.push(id), features.set(id, feature)) },
    store: { get: () => state, subscribe: () => () => {} },
    group: new Set()
  })
  shell['start']!.call(fake.self)
  return { gates, features, names: () => fake.names(), engine: (name: string) => fake.calls.filter((call) => call.name === `engine.${name}`).length }
}

describe('the download listener of a window', () => {
  it('is registered once with its engine, by the main window and by a private window: a second one doubled every publication of a download', () => {
    expect(start('main').engine('onDownload')).toBe(1)
    expect(start('private').engine('onDownload')).toBe(1)
  })

  it('is not registered by a second window over the same tabs: the main window keeps the downloads of the group', () => {
    expect(start('secondary').engine('onDownload')).toBe(0)
  })
})

describe('the live folders', () => {
  // A private window has a store of its own and is never read: the gate is made by the main window only.
  it('are gated by the main window only, never by a private or a second window', () => {
    expect(start('main').gates).toContain('live-folders')
    expect(start('private').gates).not.toContain('live-folders')
    expect(start('secondary').gates).not.toContain('live-folders')
  })
})

describe('the Dock badge', () => {
  const platform = process.platform
  afterEach(() => Object.defineProperty(process, 'platform', { value: platform }))
  const on = (system: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value: system })

  it('is gated on macOS by the main window only, and its gate starts the badge', () => {
    on('darwin')
    const main = start('main')
    expect(main.names()).not.toContain('startDockBadge')
    main.features.get('dock-badge')!.start()
    expect(main.names()).toContain('startDockBadge')
    expect(start('private').gates).not.toContain('dock-badge')
    expect(start('secondary').gates).not.toContain('dock-badge')
  })

  it.each(['win32', 'linux'] as const)('is gated on %s too, by the main window only', (system) => {
    on(system)
    const main = start('main')
    main.features.get('dock-badge')!.start()
    expect(main.names()).toContain('startDockBadge')
    expect(start('private').gates).not.toContain('dock-badge')
    expect(start('secondary').gates).not.toContain('dock-badge')
  })
})
