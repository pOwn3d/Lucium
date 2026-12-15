// The window that asks where a download goes, or whether to save a file that can run: the one of the page that started it. The policy is made
// once and serves every window of the group, so the window is looked for when the question is asked.

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DownloadPolicy } from '../engine/types'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { setDownloadUi } = await import('./download-ui')
const shell = methodsOf(Browser.prototype)

const restores: Array<() => void> = []
afterEach(() => restores.splice(0).forEach((restore) => restore()))

/** A group of two windows, each holding the page of one tab, and the policy the first one made; `focused`: the window in front. */
function twoWindows(focused: 'first' | 'second' | null = null) {
  const asked: string[] = []
  restores.push(
    setDownloadUi({
      chooseSave: async (win) => (asked.push(`save:${(win as unknown as { name: string }).name}`), null),
      confirmExecutable: async (win) => (asked.push(`warn:${(win as unknown as { name: string }).name}`), false)
    })
  )
  const settings = { downloadAskWhere: true, openUnsaved: false, warnExecutableDownload: true }
  const group = new Set<unknown>()
  const [first] = (['first', 'second'] as const).map((name, index) => {
    const fake = fakeBrowser({
      store: { get: () => ({ settings }) },
      win: { name, isDestroyed: () => false, isFocused: () => focused === name },
      pages: new Map([[`tab-${index + 1}`, {}]]),
      creating: new Set(),
      ownsPage: shell['ownsPage'],
      ownerOf: shell['ownerOf'],
      noticeWindow: shell['noticeWindow']
    })
    fake.self['group'] = group
    group.add(fake.self)
    return fake.self
  })
  const policy = shell['downloadPolicyOfSettings']!.call(first) as DownloadPolicy
  const ask = async (pageId: string | undefined) => {
    await policy.ask!({ filename: 'a.pdf', folder: '/tmp', url: 'https://site.example/a.pdf', pageId })
    await policy.confirmExecutable!({ filename: 'a.pkg', host: 'site.example', pageId })
    return asked.splice(0)
  }
  return { ask }
}

describe('the window of the questions of a download', () => {
  it('is the one that holds the page the download started from, for both questions', async () => {
    const { ask } = twoWindows('first')
    expect(await ask('tab-2')).toEqual(['save:second', 'warn:second'])
    expect(await ask('tab-1')).toEqual(['save:first', 'warn:first'])
  })

  it('is the window in front when no window holds the page, or no page is known', async () => {
    const { ask } = twoWindows('second')
    expect(await ask('tab-gone')).toEqual(['save:second', 'warn:second'])
    expect(await ask(undefined)).toEqual(['save:second', 'warn:second'])
  })

  it('is the window that made the policy when none is in front', async () => {
    const { ask } = twoWindows(null)
    expect(await ask(undefined)).toEqual(['save:first', 'warn:first'])
  })
})
