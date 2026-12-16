// The icon a tab is told when its page announces its icons. Electron gives them sorted by address (a `flat_set<GURL>`), so the first one is
// not the one the page means: the links are read back (engine/page-icon.ts, pickPageIcon). The web contents are fakes.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'
import { PAGE_ICON_TIMEOUT_MS } from './page-icon'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

afterEach(() => vi.useRealTimers())

const link = (href: string, more: Record<string, unknown> = {}) => ({ href, type: '', sizes: '', matches: true, ...more })
const PALETTE = 'https://assets.example/a-palette.png'
const SITE = 'https://site.example/favicon.svg'
/** As Electron sends them: sorted by address. */
const ANNOUNCED = [PALETTE, SITE]
const flush = () => new Promise((resolve) => setImmediate(resolve))

async function page(read: (script: string) => Promise<unknown>) {
  const update = vi.fn()
  const { wc } = await makePage({ events: { update } })
  const executeJavaScript = vi.fn(read)
  Object.assign(wc.mainFrame, { executeJavaScript })
  const icons = () => update.mock.calls.map(([patch]) => (patch as { faviconUrl?: string }).faviconUrl).filter(Boolean)
  return { wc, icons, executeJavaScript }
}

describe('the icon of a page that announces several', () => {
  it('is the one the page means, not the first address in the alphabet', async () => {
    const { wc, icons } = await page(async () => [link(PALETTE, { sizes: '16x16' }), link(SITE, { type: 'image/svg+xml' })])
    wc.emit('page-favicon-updated', {}, ANNOUNCED)
    await flush()
    expect(icons()).toEqual([SITE])
  })

  it('drops the answer about an announcement that a newer one replaced', async () => {
    let answer: (links: unknown) => void = () => undefined
    const { wc, icons } = await page(() => new Promise((resolve) => (answer = resolve)))
    wc.emit('page-favicon-updated', {}, ANNOUNCED)
    wc.emit('page-favicon-updated', {}, ['https://other.example/favicon.ico'])
    answer([link(SITE)])
    await flush()
    expect(icons()).toEqual(['https://other.example/favicon.ico'])
  })

  it('is the first announced one, with a line in the log, when the page cannot be read', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { wc, icons } = await page(async () => {
      throw new Error('gone')
    })
    wc.emit('page-favicon-updated', {}, ANNOUNCED)
    await flush()
    expect(icons()).toEqual([PALETTE])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot read the icon links'), 'gone')
    warn.mockRestore()
  })

  it('is the first announced one when the page never answers', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { wc, icons } = await page(() => new Promise(() => undefined))
    vi.useFakeTimers()
    wc.emit('page-favicon-updated', {}, ANNOUNCED)
    await vi.advanceTimersByTimeAsync(PAGE_ICON_TIMEOUT_MS)
    expect(icons()).toEqual([PALETTE])
    warn.mockRestore()
  })
})

describe('the icon of a page that announces one', () => {
  it('is told at once, without a script in the page', async () => {
    const { wc, icons, executeJavaScript } = await page(async () => [])
    wc.emit('page-favicon-updated', {}, [SITE])
    expect(icons()).toEqual([SITE])
    expect(executeJavaScript).not.toHaveBeenCalled()
  })
})
