// « Copy Text from Image » in the menu of a page: beside « Copy Image », on macOS, Windows, and Linux once Tesseract is installed.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { makePage, menus } from './electron-page.test-support'
import { t } from '@shared/i18n'

const tesseract = vi.hoisted(() => ({ installed: true }))
vi.mock('../ocr/engines', async (importOriginal) => ({ ...(await importOriginal<typeof import('../ocr/engines')>()), tesseractPath: () => (tesseract.installed ? '/usr/bin/tesseract' : undefined) }))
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
  afterEach(() => {
    on(platform)
    tesseract.installed = true
  })

  it('says what to install instead of its two entries on Linux without Tesseract', async () => {
    on('linux')
    tesseract.installed = false
    const { items } = await imageMenu({ copyImageText: vi.fn(), translateImage: vi.fn(), menuOptions: () => ({ qrCode: false, readAloud: false, translate: true }) })
    const labels = items.map((item) => item.label)
    expect(labels).not.toContain(t('engine.copier-le-texte-de-l-image'))
    expect(labels).not.toContain(t('engine.traduire-le-texte-de-l-image'))
    expect(items.find((item) => item.label === t('engine.texte-d-image-sans-tesseract'))).toMatchObject({ enabled: false })
  })

  it.each(['darwin', 'win32'] as const)('does not look for Tesseract on %s', async (name) => {
    on(name)
    tesseract.installed = false
    const { items } = await imageMenu({ copyImageText: vi.fn() })
    expect(items.map((item) => item.label)).toContain(t('engine.copier-le-texte-de-l-image'))
  })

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

  it('offers it on Linux too, where the Tesseract of the machine reads it', async () => {
    on('linux')
    const { items } = await imageMenu({ copyImageText: vi.fn() })
    expect(items.map((item) => item.label)).toContain(t('engine.copier-le-texte-de-l-image'))
  })
})

describe('« Traduire le texte de l’image »', () => {
  afterEach(() => on(platform))

  it('is offered beside « Copier le texte de l’image » while the translation is on, and hands the place of the click in the page', async () => {
    on('darwin')
    const translateImage = vi.fn((_at: { x: number; y: number }, copyImage: () => void) => copyImage())
    const { wc, items } = await imageMenu({ copyImageText: vi.fn(), translateImage, menuOptions: () => ({ qrCode: false, readAloud: false, translate: true }) })
    const labels = items.map((item) => item.label)
    expect(labels.indexOf(t('engine.traduire-le-texte-de-l-image'))).toBe(labels.indexOf(t('engine.copier-le-texte-de-l-image')) + 1)
    items.find((item) => item.label === t('engine.traduire-le-texte-de-l-image'))!.click!()
    expect(translateImage).toHaveBeenCalledWith({ x: 10, y: 20 }, expect.any(Function))
    expect(wc.copyImageAt).toHaveBeenCalledWith(10, 20)
  })

  it.each([
    ['darwin', false],
    ['linux', false]
  ] as const)('is not offered on %s with the translation %s', async (name, translate) => {
    on(name)
    const { items } = await imageMenu({ copyImageText: vi.fn(), translateImage: vi.fn(), menuOptions: () => ({ qrCode: false, readAloud: false, translate }) })
    expect(items.map((item) => item.label)).not.toContain(t('engine.traduire-le-texte-de-l-image'))
  })
})
