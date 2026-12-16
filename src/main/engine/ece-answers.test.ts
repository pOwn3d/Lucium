// What chrome.action reads back and what chrome.notifications answers, over the handlers the library registers.

import { describe, expect, it, vi } from 'vitest'
import { answerActionGetters, answerNotifications, type EceHandler } from './ece-router'

const ID = 'abcdefghijklmnopabcdefghijklmnop'
const event = { extension: { id: ID, manifest: { name: 'Probe' } } }

describe('chrome.action getters', () => {
  /** The library's getters: what was set for the tab when something was, else what was set for every tab. */
  function library(all: Record<string, unknown>, tabs: Record<number, Record<string, unknown>> = {}) {
    const getter = (prop: string): EceHandler => ({ callback: (_event, details) => (tabs[(details as { tabId?: number }).tabId ?? -1] ?? all)[prop] })
    const router = { handlers: new Map([['browserAction.getBadgeText', getter('text')], ['browserAction.getBadgeBackgroundColor', getter('color')], ['browserAction.getTitle', getter('title')], ['browserAction.getPopup', getter('popup')]]) }
    answerActionGetters(router)
    return (name: string, details?: unknown) => router.handlers.get(`browserAction.${name}`)!.callback(event, details)
  }

  it('answers what the platform answers for what was never set', async () => {
    const ask = library({})
    await expect(ask('getBadgeText')).resolves.toBe('')
    await expect(ask('getBadgeBackgroundColor', {})).resolves.toEqual([0, 0, 0, 0])
    await expect(ask('getTitle', {})).resolves.toBe('Probe')
    await expect(ask('getPopup', {})).resolves.toBe('')
  })

  it('answers the whole address of the popup, and what every tab has for a tab that was given something else', async () => {
    const ask = library({ text: '3', popup: 'popup.html' }, { 7: { title: 'Seven' } })
    await expect(ask('getPopup', {})).resolves.toBe(`chrome-extension://${ID}/popup.html`)
    await expect(ask('getBadgeText', { tabId: 7 })).resolves.toBe('3')
    await expect(ask('getTitle', { tabId: 7 })).resolves.toBe('Seven')
  })
})

describe('chrome.notifications', () => {
  /** The library's notifications: a registry keyed `<extension>-<id>`, and handlers that answer as it does. */
  function library() {
    const registry = new Map<string, { removeAllListeners: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }>()
    const made: Array<{ id: unknown; options: unknown }> = []
    const handlers = new Map<string, EceHandler>([
      ['notifications.create', { callback: (_event, id, options) => {
        made.push({ id, options })
        registry.set(`${ID}-${String(id)}`, { removeAllListeners: vi.fn(), close: vi.fn() })
        return id
      } }],
      ['notifications.getAll', { callback: () => [...registry.keys()].map((key) => key.slice(ID.length + 1)) }],
      ['notifications.clear', { callback: (_event, id) => void registry.delete(`${ID}-${String(id)}`) }],
      ['notifications.update', { callback: () => undefined }]
    ])
    let n = 0
    answerNotifications({ ctx: { router: { handlers, sendEvent: () => {} } }, api: { notifications: { registry } } } as never, () => `id-${++n}`)
    const ask = (name: string, ...args: unknown[]) => handlers.get(`notifications.${name}`)!.callback(event, ...args)
    return { ask, registry, made }
  }

  it('gives each notification created without an id one of its own', async () => {
    const { ask } = library()
    await expect(ask('create', { title: 'a' })).resolves.toBe('id-1')
    await expect(ask('create', '', { title: 'b' })).resolves.toBe('id-2')
    await expect(ask('create', 'mine', { title: 'c' })).resolves.toBe('mine')
  })

  it('lists them as an object, and says whether there was one to clear', async () => {
    const { ask } = library()
    await ask('create', 'a', { title: 'a' })
    await expect(ask('getAll')).resolves.toEqual({ a: true })
    await expect(ask('clear', 'a')).resolves.toBe(true)
    await expect(ask('clear', 'a')).resolves.toBe(false)
    await expect(ask('getAll')).resolves.toEqual({})
  })

  it('shows the new content on update, takes the old one down without telling the extension it was closed, and answers false for none', async () => {
    const { ask, registry, made } = library()
    await expect(ask('update', 'a', { message: 'x' })).resolves.toBe(false)
    await ask('create', 'a', { title: 'Download', message: '10 %' })
    const old = registry.get(`${ID}-a`)!
    await expect(ask('update', 'a', { message: '90 %' })).resolves.toBe(true)
    expect(old.removeAllListeners).toHaveBeenCalled()
    expect(old.close).toHaveBeenCalled()
    expect(old.removeAllListeners.mock.invocationCallOrder[0]!).toBeLessThan(old.close.mock.invocationCallOrder[0]!)
    expect(made.at(-1)).toEqual({ id: 'a', options: { title: 'Download', message: '90 %' } })
  })

  /** As Electron is off macOS: `close()` takes the notification down, and the `close` event comes later (`late`) or never. */
  function lateCloses() {
    type Shown = { removeAllListeners(event?: string): void; close(): void }
    const registry = new Map<string, Shown>()
    const late: Array<() => void> = []
    const sent: unknown[][] = []
    const handlers = new Map<string, EceHandler>([
      ['notifications.create', { callback: async (_event, id) => {
        const key = `${ID}-${String(id)}`
        registry.get(key)?.close()
        let listening = true
        registry.set(key, {
          removeAllListeners: () => { listening = false },
          close: () => void late.push(() => { if (listening) registry.delete(key) })
        })
        return id
      } }],
      ['notifications.getAll', { callback: () => [...registry.keys()].map((key) => key.slice(ID.length + 1)) }],
      ['notifications.clear', { callback: (_event, id) => registry.get(`${ID}-${String(id)}`)?.close() }],
      ['notifications.update', { callback: () => undefined }]
    ])
    answerNotifications({ ctx: { router: { handlers, sendEvent: (...args: unknown[]) => void sent.push(args) } }, api: { notifications: { registry } } } as never, () => 'made')
    const ask = (name: string, ...args: unknown[]) => handlers.get(`notifications.${name}`)!.callback(event, ...args)
    return { ask, sent, closes: () => late.splice(0).forEach((close) => close()) }
  }

  it('takes a cleared notification out at once, without the close event of Electron, and tells the extension once', async () => {
    const { ask, sent, closes } = lateCloses()
    await ask('create', 'a', { title: 'a' })
    await expect(ask('clear', 'a')).resolves.toBe(true)
    await expect(ask('getAll')).resolves.toEqual({})
    await expect(ask('clear', 'a')).resolves.toBe(false)
    closes()
    expect(sent).toEqual([[ID, 'notifications.onClosed', 'a', false]])
  })

  it('keeps the notification made again under the same id when the old one closes late', async () => {
    const { ask, closes } = lateCloses()
    await ask('create', 'a', { title: 'one' })
    await ask('create', 'a', { title: 'two' })
    closes()
    await expect(ask('getAll')).resolves.toEqual({ a: true })
  })

  it('fails loudly when the library keeps its notifications somewhere else', () => {
    expect(() => answerNotifications({} as never, () => 'x')).toThrow('changed its internals')
  })
})
