// The real `noteDownload` of the shell on a stand-in for the window (browser-fake.test-support.ts): which window drives the progress bar of its icon.

import { describe, expect, it, vi } from 'vitest'
import type { DownloadInfo } from '@shared/model'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const row = (patch: Partial<DownloadInfo> = {}): DownloadInfo => ({ id: 'dl-1', filename: 'f.zip', url: 'https://example.org/f.zip', path: '/tmp/f.zip', state: 'progressing', receivedBytes: 50, totalBytes: 100, startedAt: 1, ...patch })

function windowOf({ isPrivate = false, secondary = false, destroyed = false } = {}) {
  const setProgressBar = vi.fn()
  const fake = fakeBrowser({
    win: { isDestroyed: () => destroyed, setProgressBar },
    isPrivate: () => isPrivate,
    isSecondary: () => secondary,
    downloads: [],
    dismissedDownloads: new Set(),
    downloadSources: new Map(),
    publish: () => undefined
  })
  return { note: (download: DownloadInfo) => shell['noteDownload']!.call(fake.self, download, undefined), setProgressBar }
}

describe('the progress bar of the application icon', () => {
  it('follows the download of the main window, then goes', () => {
    const main = windowOf()
    main.note(row())
    expect(main.setProgressBar).toHaveBeenLastCalledWith(0.5)
    main.note(row({ state: 'completed', receivedBytes: 100 }))
    expect(main.setProgressBar).toHaveBeenLastCalledWith(-1)
  })

  it('shows nothing of a private tab', () => {
    const main = windowOf()
    main.note(row({ private: true }))
    expect(main.setProgressBar).toHaveBeenLastCalledWith(-1)
  })

  it.each([{ isPrivate: true }, { secondary: true }, { destroyed: true }])('is left alone by a window that is %o', (kind) => {
    const other = windowOf(kind)
    other.note(row())
    expect(other.setProgressBar).not.toHaveBeenCalled()
  })
})

// The bytes of a download move four times a second: sending the whole state that often is the cost this avoids.
describe('what a download report sends to the interface', () => {
  function windowWithQueue() {
    const publish = vi.fn()
    const soon = vi.fn()
    const fake = fakeBrowser({
      win: { isDestroyed: () => false, setProgressBar: vi.fn() },
      isPrivate: () => false,
      isSecondary: () => false,
      downloads: [],
      dismissedDownloads: new Set(),
      downloadSources: new Map(),
      group: [{ publishQueue: { soon } }],
      publish
    })
    return { note: (download: DownloadInfo) => shell['noteDownload']!.call(fake.self, download, undefined), publish, soon }
  }

  it('publishes at once when a download appears or changes state, and only soon for bytes', () => {
    const w = windowWithQueue()
    w.note(row())
    expect(w.publish).toHaveBeenCalledTimes(1)
    w.note(row({ receivedBytes: 60 }))
    expect(w.publish).toHaveBeenCalledTimes(1)
    expect(w.soon).toHaveBeenCalledTimes(1)
    w.note(row({ state: 'completed', receivedBytes: 100 }))
    expect(w.publish).toHaveBeenCalledTimes(2)
    expect(w.soon).toHaveBeenCalledTimes(1)
  })
})
