// The JSON viewer of the pages (json-viewer.ts) on stand-ins of the web contents: what marks a tab, when the viewer is put in a page, and that nothing is
// bound or run while the setting is off.

import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fr } from '@shared/i18n-fr'
import { plainSpaces } from '@shared/french-typography'
import { JSON_VIEW_WORLD } from '@shared/json-view-engine'
import { JSON_VIEW_PROBE } from '@shared/json-view-script'
import { JsonViewer, jsonViewMessages } from './json-viewer'

/** A web contents as far as the viewer goes: its events, its address, and what was run in it. */
class FakePage extends EventEmitter {
  runs: string[] = []
  styles: string[] = []
  destroyed = false
  constructor(
    readonly id: number,
    public url: string,
    private readonly probe: unknown = true,
    private readonly state: unknown = { ok: true, values: 3 }
  ) {
    super()
  }
  getURL(): string {
    return this.url
  }
  isDestroyed(): boolean {
    return this.destroyed
  }
  executeJavaScriptInIsolatedWorld(world: number, scripts: { code: string }[]): Promise<unknown> {
    expect(world).toBe(JSON_VIEW_WORLD)
    this.runs.push(scripts[0]!.code)
    return Promise.resolve(scripts[0]!.code === JSON_VIEW_PROBE ? this.probe : this.state)
  }
  insertCSS(css: string): Promise<string> {
    this.styles.push(css)
    return Promise.resolve('key')
  }
}
const asContents = (page: FakePage) => page as unknown as Parameters<JsonViewer['attach']>[0]

const JSON_ANSWER = { statusCode: 200, responseHeaders: { 'Content-Type': ['application/json'] } }
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setImmediate(resolve))
}

/** A page that loads a document: the navigation starts, the answer is seen (or not), the page commits and finishes loading. */
async function load(viewer: JsonViewer, page: FakePage, url: string, answer?: Record<string, unknown>): Promise<void> {
  page.url = url
  page.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false })
  if (answer) viewer.noteAnswer({ webContentsId: page.id, url, ...answer })
  page.emit('did-navigate', {}, url)
  page.emit('did-finish-load')
  await settle()
}

afterEach(() => vi.restoreAllMocks())

describe('while the setting is off', () => {
  it('binds nothing to a page, marks nothing and runs nothing: a page that loads a JSON document is left as it is', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.attach(asContents(page))
    expect(page.eventNames()).toEqual([])
    await load(viewer, page, 'https://api.example/items', JSON_ANSWER)
    expect(page.runs).toEqual([])
    expect(page.styles).toEqual([])
  })

  it('lets go of every page, and of every mark, when it is switched off', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    expect(page.listenerCount('did-finish-load')).toBe(1)
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    viewer.set(false, [asContents(page)])
    expect(page.eventNames()).toEqual([])
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
    // On again: the mark of before is gone, so the page that loaded then is not shown now.
    viewer.set(true, [asContents(page)])
    page.url = 'https://api.example/items'
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
  })
})

describe('while it is on', () => {
  it('puts the viewer in a page whose answer may be JSON, after the probe has said the page is a text that starts like JSON, and not before', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    await load(viewer, page, 'https://api.example/items', JSON_ANSWER)
    expect(page.runs).toHaveLength(2)
    expect(page.runs[0]).toBe(JSON_VIEW_PROBE)
    expect(page.runs[1]).toContain('__luciumJsonView')
    // The style sheet: the roles of the interface, its buttons, then the viewer's rules.
    expect(page.styles).toHaveLength(1)
    expect(page.styles[0]).toContain('--surface:')
    expect(page.styles[0]).toContain('.tk-btn')
    expect(page.styles[0]).toContain('.jv-tree')
    // The words are the ones of the catalogue, handed over as data.
    expect(page.runs[1]).toContain('"big-title":')
  })

  it('runs nothing in a page that was not marked: an HTML page, a page that none of the answers named', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    await load(viewer, page, 'https://example.org/', { statusCode: 200, responseHeaders: { 'Content-Type': ['text/html; charset=utf-8'] } })
    await load(viewer, page, 'https://example.org/other')
    expect(page.runs).toEqual([])
    expect(page.styles).toEqual([])
  })

  it('puts in nothing when the probe says the page is not a text that starts like JSON (a .json address that answered plain text, or a page of a site)', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank', false)
    viewer.set(true, [asContents(page)])
    await load(viewer, page, 'https://example.org/data.json', { statusCode: 200, responseHeaders: { 'Content-Type': ['text/plain'] } })
    expect(page.runs).toEqual([JSON_VIEW_PROBE])
    expect(page.styles).toEqual([])
  })

  it('serves a mark once: the page is not looked at again when it finishes loading a second time', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    await load(viewer, page, 'https://api.example/items', JSON_ANSWER)
    page.runs.length = 0
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
  })

  it('throws the mark away when the page starts another navigation: what was seen of a document is not the next one’s', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    page.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false })
    page.url = 'https://api.example/items'
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
    // A navigation inside the document, or one of a frame, throws nothing away.
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    page.emit('did-start-navigation', { isMainFrame: true, isSameDocument: true })
    page.emit('did-start-navigation', { isMainFrame: false, isSameDocument: false })
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toHaveLength(2)
  })

  it('shows nothing in a page that is not at the address of the answer: view-source: of a JSON page, a page that went elsewhere while it loaded', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    page.url = 'view-source:https://api.example/items'
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    page.url = 'https://api.example/other'
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
    // The fragment is no part of the answer: the same page with a #, shown.
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    page.url = 'https://api.example/items#top'
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toHaveLength(2)
  })

  it('does not mark a download, a redirect, or the answer for a web contents that is not a page it listens to', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    const stranger = new FakePage(2, 'about:blank')
    for (const answer of [
      { statusCode: 200, responseHeaders: { 'Content-Type': ['application/json'], 'Content-Disposition': ['attachment; filename=a.json'] } },
      { statusCode: 302, responseHeaders: { 'Content-Type': ['application/json'] } }
    ]) {
      await load(viewer, page, 'https://api.example/items', answer)
    }
    expect(page.runs).toEqual([])
    viewer.noteAnswer({ webContentsId: 2, url: 'https://api.example/items', ...JSON_ANSWER })
    stranger.url = 'https://api.example/items'
    viewer.attach(asContents(stranger))
    stranger.emit('did-finish-load')
    await settle()
    expect(stranger.runs).toEqual([])
  })

  it('marks a JSON file of the disk by its address when the tab commits it, and a page whose answer was plain text only if its address ends like a JSON file', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    await load(viewer, page, 'file:///Users/me/data.json')
    expect(page.runs).toHaveLength(2)
    expect(page.runs[1]).toContain('"kind":"maybe"')
    page.runs.length = 0
    await load(viewer, page, 'file:///Users/me/notes.txt')
    expect(page.runs).toEqual([])
    await load(viewer, page, 'https://example.org/data.json', { statusCode: 200, responseHeaders: { 'Content-Type': ['text/plain'] } })
    expect(page.runs).toHaveLength(2)
    expect(page.runs[1]).toContain('"kind":"maybe"')
  })

  it('tells the page what the server said: "json" for a type that is JSON', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    await load(viewer, page, 'https://api.example/items', JSON_ANSWER)
    expect(page.runs[1]).toContain('"kind":"json"')
    expect(page.runs[1]).toContain('"maxLength":33554432')
    expect(page.runs[1]).toContain('"openLevels":2')
  })

  it('says in the log, and leaves the page, when the page answers with something that is not a state, or fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const viewer = new JsonViewer()
    const odd = new FakePage(1, 'about:blank', true, { ok: 'yes' })
    viewer.set(true, [asContents(odd)])
    await load(viewer, odd, 'https://api.example/items', JSON_ANSWER)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('not a state of the viewer'))
    warn.mockClear()
    const failed = new FakePage(2, 'about:blank', true, { ok: false, reason: 'failed' })
    viewer.attach(asContents(failed))
    await load(viewer, failed, 'https://api.example/items', JSON_ANSWER)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not read the document'))
    warn.mockClear()
    const gone = new FakePage(3, 'about:blank')
    vi.spyOn(gone, 'executeJavaScriptInIsolatedWorld').mockRejectedValue(new Error('Script failed to execute'))
    viewer.attach(asContents(gone))
    await load(viewer, gone, 'https://api.example/items', JSON_ANSWER)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('could not be put in the page'), 'Script failed to execute')
  })

  it('forgets a page that is destroyed, with its marks', async () => {
    const viewer = new JsonViewer()
    const page = new FakePage(1, 'about:blank')
    viewer.set(true, [asContents(page)])
    viewer.noteAnswer({ webContentsId: 1, url: 'https://api.example/items', ...JSON_ANSWER })
    page.destroyed = true
    page.emit('destroyed')
    page.emit('did-finish-load')
    await settle()
    expect(page.runs).toEqual([])
    // A page that is destroyed is not bound: attach does nothing for it.
    viewer.attach(asContents(page))
    expect(page.listenerCount('did-finish-load')).toBe(1)
  })
})

describe('the words of the page', () => {
  it('are every sentence of the viewer, from the catalogue of the language of the interface', () => {
    const messages = jsonViewMessages()
    expect(Object.keys(messages).length).toBeGreaterThan(40)
    // `t()` writes the French with its non-breaking spaces: the words are the same ones.
    expect(plainSpaces(messages['no-results']!)).toBe(plainSpaces(fr['json-view.no-results']))
    for (const [name, sentence] of Object.entries(messages)) expect(plainSpaces(sentence), name).toBe(plainSpaces((fr as Record<string, string>)[`json-view.${name}`]!))
  })

  it('leave no key of the catalogue unused: the viewer reads them all', () => {
    const read = new Set(Object.keys(jsonViewMessages()))
    const catalogue = Object.keys(fr).filter((name) => name.startsWith('json-view.')).map((name) => name.slice('json-view.'.length))
    expect(catalogue.filter((name) => !read.has(name))).toEqual([])
  })
})
