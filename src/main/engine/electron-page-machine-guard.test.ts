// A document of the web sends its tab neither to a local file nor to DevTools, by a link, a script or a redirect.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makePage } from './electron-page.test-support'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}))
afterEach(() => vi.restoreAllMocks())

async function goes(from: string, event: 'will-navigate' | 'will-redirect', to: string): Promise<boolean> {
  const { wc } = await makePage()
  wc.getURL = () => from
  const preventDefault = vi.fn()
  wc.emit(event, { preventDefault }, to)
  return preventDefault.mock.calls.length === 0
}

describe('the navigation of a page of the web', () => {
  for (const event of ['will-navigate', 'will-redirect'] as const) {
    it(`is stopped on the way to a local file or DevTools (${event})`, async () => {
      expect(await goes('https://a.example/', event, 'file:///etc/hosts')).toBe(false)
      expect(await goes('https://a.example/', event, 'devtools://devtools/bundled/inspector.html')).toBe(false)
      expect(await goes('https://a.example/', event, 'https://b.example/')).toBe(true)
    })
  }

  it('lets a local document go to another local one', async () => {
    expect(await goes('file:///a.html', 'will-navigate', 'file:///b.html')).toBe(true)
  })
})
