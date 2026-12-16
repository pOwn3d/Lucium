import { afterEach, describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/model'
import type { ToolCommand } from '@shared/page-tools'
import { initScrollMemory } from '../scroll-memory-store'
import { Browser } from './browser'
import { methodsOf } from './browser-fake.test-support'

const shell = methodsOf(Browser.prototype)
const URL_A = 'https://a.example/long'

function fake(options: { rememberScroll?: boolean; tabPrivate?: boolean; windowPrivate?: boolean; url?: string } = {}) {
  const commands: ToolCommand[] = []
  const state = { spaces: [] as unknown[], readLater: [] as Array<{ url: string }>, settings: { ...defaultSettings(), rememberScroll: options.rememberScroll ?? true }, splits: [] as unknown[], tabs: [{ id: 't1', url: options.url ?? URL_A, ...(options.tabPrivate ? { private: true } : {}) }] }
  const self = {
    store: { get: () => state },
    isPrivate: () => options.windowPrivate === true,
    scrollRestored: new Set<string>(),
    keepReadProgress: (): void => undefined,
    pages: new Map([['t1', { toolCommand: (command: ToolCommand) => void commands.push(command) }]])
  }
  return { self, commands }
}

afterEach(() => initScrollMemory(null))

describe('the scroll memory in the window', () => {
  it('keeps what the page reports and gives it back to the first document of the next page of the tab', () => {
    initScrollMemory(null)
    const { self, commands } = fake()
    shell['keepScrollPosition']!.call(self, 't1', 1800)
    shell['restoreScrollOnce']!.call(self, 't1')
    expect(commands).toEqual([{ tool: 'scrollMemory', y: 1800 }])
    // A later document of the same page (a navigation inside it) is not pulled back.
    shell['restoreScrollOnce']!.call(self, 't1')
    expect(commands).toHaveLength(1)
  })

  it('does nothing while the setting is off', () => {
    const { self, commands } = fake({ rememberScroll: false })
    shell['keepScrollPosition']!.call(self, 't1', 1800)
    shell['restoreScrollOnce']!.call(self, 't1')
    expect(commands).toEqual([])
  })

  it('keeps nothing of a private tab or a private window', () => {
    for (const options of [{ tabPrivate: true }, { windowPrivate: true }]) {
      const { self, commands } = fake(options)
      shell['keepScrollPosition']!.call(self, 't1', 1800)
      const normal = fake()
      shell['restoreScrollOnce']!.call(normal.self, 't1')
      expect(normal.commands, JSON.stringify(options)).toEqual([])
      shell['restoreScrollOnce']!.call(self, 't1')
      expect(commands).toEqual([])
    }
  })

  it('gives nothing back when the tab is at another address than the one the position was read on', () => {
    initScrollMemory(null)
    shell['keepScrollPosition']!.call(fake().self, 't1', 1800)
    const moved = fake({ url: 'https://a.example/other' })
    shell['restoreScrollOnce']!.call(moved.self, 't1')
    expect(moved.commands).toEqual([])
  })
})

describe('the progress of a page of « Lire plus tard »', () => {
  const inList = (options: Parameters<typeof fake>[0] = {}, url = URL_A) => {
    const sent: unknown[] = []
    const { self } = fake(options)
    const state = self.store.get()
    state.readLater.push({ url })
    const stand = { ...self, dispatch: (action: unknown) => void sent.push(action) }
    return { self: { ...stand, keepReadProgress: (id: string, share: number) => shell['keepReadProgress']!.call(stand, id, share) }, sent }
  }

  it('is sent to the reducer from what the page reports, the scroll memory on or off', () => {
    for (const rememberScroll of [true, false]) {
      initScrollMemory(null)
      const { self, sent } = inList({ rememberScroll })
      shell['keepScrollPosition']!.call(self, 't1', 1800, 0.404)
      expect(sent).toEqual([{ type: 'readlater/progress', url: URL_A, profileId: 'default', percent: 40 }])
    }
  })

  it('is sent from the reader too, which leaves the position of the page as it was', () => {
    initScrollMemory(null)
    const { self, sent } = inList()
    shell['keepReadProgress']!.call(self, 't1', 0.7)
    expect(sent).toEqual([{ type: 'readlater/progress', url: URL_A, profileId: 'default', percent: 70 }])
  })

  it('is not sent from the reader of a private tab or of a private window', () => {
    for (const options of [{ tabPrivate: true }, { windowPrivate: true }]) {
      const { self, sent } = inList(options)
      shell['keepReadProgress']!.call(self, 't1', 0.5)
      expect(sent).toEqual([])
    }
  })

  it('goes on after an anchor of the article, to the entry of the list, and not to another route', () => {
    for (const [tabUrl, listed] of [[`${URL_A}#part-2`, URL_A], [URL_A, `${URL_A}#intro`]] as const) {
      const { self, sent } = inList({ url: tabUrl }, listed)
      shell['keepReadProgress']!.call(self, 't1', 0.5)
      expect(sent).toEqual([{ type: 'readlater/progress', url: listed, profileId: 'default', percent: 50 }])
      expect(shell['toolsFor']!.call({ ...self, syncedSplits: new Set() }, 't1')).toMatchObject({ scrollMemory: true })
    }
    const route = inList({ url: `${URL_A}#/other` }, `${URL_A}#/one`)
    shell['keepReadProgress']!.call(route.self, 't1', 0.5)
    expect(route.sent).toEqual([])
  })

  it('is not sent for a private tab, a private window, or a page that is not in the list', () => {
    for (const [options, url] of [[{ tabPrivate: true }, URL_A], [{ windowPrivate: true }, URL_A], [{}, 'https://b.example/']] as const) {
      const { self, sent } = inList(options, url)
      shell['keepScrollPosition']!.call(self, 't1', 1800, 0.5)
      expect(sent).toEqual([])
    }
  })
})
