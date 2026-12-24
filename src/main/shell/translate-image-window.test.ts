// « Translate an image or a zone » in a window: what is read, and the laid translation taken away when its panel is left, closed or replaced
// (browser-fake.test-support.ts stands in for the window).

import { describe, expect, it, vi } from 'vitest'
import type { ImageSource } from '../translate/image-text'
import { fakeBrowser, methodsOf, overlayHost } from './browser-fake.test-support'

// The shell reaches Electron only when a method runs.
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const imageOfClick = vi.hoisted(() => vi.fn(async (_copyImage: () => void) => Buffer.from('clicked')))
vi.mock('./image-text', () => ({ imageOfClick, systemLineEngine: vi.fn(), copyTextOfImage: vi.fn() }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const share = { x: 0.1, y: 0.2, width: 0.5, height: 0.25 }
const rect = { x: 10, y: 20, width: 100, height: 70 }

/** A window that notes what it is given to translate, and the panel it opens for it. */
function host(own: Record<string, unknown> = {}) {
  const sources: ImageSource[] = []
  const openOverlay = vi.fn()
  const capture = vi.fn(async (_full: boolean, _rect?: object) => Buffer.from('captured'))
  const page = { capture, viewSize: () => ({ width: 1000, height: 800 }) }
  const run = vi.fn(async (_code: string): Promise<unknown> => share)
  const fake = fakeBrowser({
    imageStep: 0,
    imageTranslation: () => ({ start: (source: ImageSource) => void sources.push(source) }),
    showImageText: shell['showImageText'],
    openOverlay,
    pages: new Map([['a', page]]),
    translatePageOf: () => ({ run }),
    regionUnder: () => ({ tabId: 'a', page, rect, share }),
    ...own
  })
  return { self: fake.self, sources, openOverlay, capture, page, run }
}

describe('the translation laid over a picture, when its panel is left', () => {
  const open = () => {
    const hide = vi.fn()
    const fake = overlayHost({ qrCode: false }, { imageText: { hide }, imageTextLeft: shell['imageTextLeft'], overlayRequest: { panel: 'translateimage', step: 1 } })
    return { hide, self: fake.self }
  }

  it('is taken away when the panel is closed', () => {
    const { hide, self } = open()
    shell['closeOverlay']!.call(self)
    expect(hide).toHaveBeenCalledTimes(1)
  })

  it('is taken away when another panel takes its place, not when the same one is drawn again', () => {
    const { hide, self } = open()
    shell['openOverlay']!.call(self, { panel: 'translateimage', step: 2 })
    expect(hide).not.toHaveBeenCalled()
    self['overlayRequest'] = { panel: 'translateimage', step: 2 }
    shell['openOverlay']!.call(self, { panel: 'qr' })
    expect(hide).toHaveBeenCalledTimes(1)
  })
})

describe('« Traduire une zone… » in a window', () => {
  it('reads the part of the page under the zone, and opens the panel', async () => {
    const t = host()
    expect(shell['translateZone']!.call(t.self, rect)).toBe(true)
    expect(t.openOverlay).toHaveBeenCalledWith({ panel: 'translateimage', step: 1 })
    expect(t.sources).toHaveLength(1)
    expect(t.sources[0]!.frame).toEqual(share)
    await t.sources[0]!.picture()
    expect(t.capture).toHaveBeenCalledWith(false, rect)
  })

  it.each([
    ['no page under the zone', { regionUnder: () => null }],
    ['a page that cannot be read', { translatePageOf: () => null }]
  ])('does nothing with %s', (_name, own) => {
    const t = host(own)
    expect(shell['translateZone']!.call(t.self, rect)).toBe(false)
    expect(t.openOverlay).not.toHaveBeenCalled()
    expect(t.sources).toEqual([])
  })
})

describe('« Traduire le texte de l’image » in a window', () => {
  const at = { x: 3, y: 4 }

  it('captures the image where the page says it is, to lay the translation over it', async () => {
    const t = host()
    const copyImage = vi.fn()
    await shell['translateImage']!.call(t.self, 'a', at, copyImage)
    expect(t.sources[0]!.frame).toEqual(share)
    await t.sources[0]!.picture()
    expect(t.capture).toHaveBeenCalledWith(false, { x: 100, y: 160, width: 500, height: 200 })
    expect(imageOfClick).not.toHaveBeenCalled()
  })

  it.each([
    ['the page does not place the image', false],
    ['the size of the view is not known', true]
  ])('reads the copied image, in the panel only, when %s', async (_name, placed) => {
    const t = host()
    if (!placed) t.run.mockResolvedValue(null)
    else t.page.viewSize = undefined as never
    const copyImage = vi.fn()
    await shell['translateImage']!.call(t.self, 'a', at, copyImage)
    expect(t.sources[0]!.frame).toBeNull()
    await t.sources[0]!.picture()
    expect(imageOfClick).toHaveBeenLastCalledWith(copyImage)
    expect(t.capture).not.toHaveBeenCalled()
  })

  it('does nothing for a tab with no page', async () => {
    const t = host()
    await shell['translateImage']!.call(t.self, 'gone', at, vi.fn())
    expect(t.openOverlay).not.toHaveBeenCalled()
    expect(t.sources).toEqual([])
  })
})
