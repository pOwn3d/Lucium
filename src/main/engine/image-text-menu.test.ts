// « Copy Text from Image » in the menu of a page: beside « Copy Image », on the systems that read text by themselves (macOS and Windows).

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage, menus } from './electron-page.test-support'
import { t } from '@shared/i18n'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))
vi.mock('electron-chrome-web-store', () => ({}))

const platform = process.platform
const on = (name: NodeJS.Platform): void => void Object.defineProperty(process, 'platform', { value: name })

async function imageMenu(events: Record<string, unknown>) {
  const { wc } = await makePage({ events })
  Object.assign(wc, { copyImageAt: vi.fn() })
  wc.emit('context-menu', {}, { linkURL: '', srcURL: 'https://site.example/a.png', mediaType: 'image', isEditable: false, selectionText: '', misspelledWord: '', dictionarySuggestions: [], x: 10, y: 20, frame: wc.mainFrame })
  return { wc: wc as typeof wc & { copyImageAt: ReturnType<typeof vi.fn> }, items: menus.at(-1)! }
}

describe('the menu of an image', () => {
  afterEach(() => on(platform))

  it.each(['darwin', 'win32'] as const)('offers to copy its text after « Copy Image Address », behind a rule, on %s, at the place of the click', async (name) => {
    on(name)
    const copyImageText = vi.fn((copyImage: () => void) => copyImage())
    const { wc, items } = await imageMenu({ copyImageText })
    const labels = items.map((item) => item.label)
    const text = labels.indexOf(t('engine.copier-le-texte-de-l-image'))
    expect(items[text - 1]).toMatchObject({ type: 'separator' })
    expect(text).toBe(labels.indexOf(t('engine.copier-l-adresse-de-l-image')) + 2)
    expect(wc.copyImageAt).not.toHaveBeenCalled()
    items.find((item) => item.label === t('engine.copier-le-texte-de-l-image'))!.click!()
    expect(wc.copyImageAt).toHaveBeenCalledWith(10, 20)
  })

  it('does not offer it on Linux, which has no text recognition of its own', async () => {
    on('linux')
    const { items } = await imageMenu({ copyImageText: vi.fn() })
    expect(items.map((item) => item.label)).toContain(t('engine.copier-l-image'))
    expect(items.map((item) => item.label)).not.toContain(t('engine.copier-le-texte-de-l-image'))
  })
})
