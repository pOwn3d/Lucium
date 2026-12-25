// The channel of « Traduire du texte… » and of the panel of a picture: what the main process refuses before anything is translated or opened.

import { describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'
import { defaultSettings } from '@shared/model'
import { registerTextTranslateIpc } from './text-translate-ipc'
import { TextTranslateWindow, setTextWindow, type TextWindow } from './text-translate-window'

function setup(translateLocal = true) {
  let handler: ((e: unknown, raw: unknown) => Promise<unknown>) | null = null
  let allowed = true
  const browser = {
    isPrivate: () => false,
    openOverlay: vi.fn(),
    closeOverlay: vi.fn(),
    translateZone: vi.fn(() => true),
    imageTextView: vi.fn(async () => null),
    translateImageText: vi.fn(async () => null),
    showImageTranslation: vi.fn(async () => true)
  }
  const translator = {
    translateText: vi.fn(async (text: string) => (text === '.' ? { ok: false, message: 'm', missing: [['de', 'en'], ['en', 'fr']] } : { ok: true, from: 'en', to: 'fr', text: 'x' })),
    installPairs: vi.fn(async () => ({ ok: true, message: 'ok' })),
    cancelInstall: vi.fn()
  }
  const made = vi.fn(() => translator)
  registerTextTranslateIpc(
    { handle: (channel: string, run: never) => void (channel === Channel.translateText && (handler = run)) } as never,
    () => allowed,
    browser as never,
    { get: () => ({ settings: { ...defaultSettings(), translateLocal } }) } as never,
    made as never
  )
  const send = (raw: unknown) => handler!({ sender: { id: 1 } }, raw)
  return { send, browser, translator, made, refuseSender: () => void (allowed = false) }
}

describe('the channel of the typed and recognised texts', () => {
  it('does nothing for a sender the window does not trust, for a request that is not one, or with the function off', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const stranger = setup()
    stranger.refuseSender()
    expect(await stranger.send({ action: 'another-zone' })).toBeNull()
    const bad = setup()
    expect(await bad.send({ action: 'text', text: 'a', from: 'en', to: 'fr', extra: 1 })).toBeNull()
    const off = setup(false)
    for (const request of [{ action: 'text', text: 'a', from: 'en', to: 'fr' }, { action: 'another-zone' }, { action: 'zone', rect: { x: 0, y: 0, width: 20, height: 20 } }]) {
      expect(await off.send(request)).toMatchObject({ ok: false, message: expect.stringContaining('désactivée') })
    }
    for (const t of [stranger, bad, off]) {
      expect(t.made).not.toHaveBeenCalled()
      expect(t.browser.openOverlay).not.toHaveBeenCalled()
      expect(t.browser.translateZone).not.toHaveBeenCalled()
    }
  })

  it('translates a text, installs the pairs found missing, and hands the zone and the panel to the window', async () => {
    const t = setup()
    expect(await t.send({ action: 'text', text: 'a', from: 'en', to: 'fr' })).toEqual({ ok: true, from: 'en', to: 'fr', text: 'x' })
    await t.send({ action: 'install', from: 'de', to: 'fr' })
    expect(t.translator.installPairs).toHaveBeenCalledWith([['de', 'en'], ['en', 'fr']])
    await t.send({ action: 'zone', rect: { x: 1, y: 2, width: 30, height: 40 } })
    expect(t.browser.closeOverlay).toHaveBeenCalled()
    expect(t.browser.translateZone).toHaveBeenCalledWith({ x: 1, y: 2, width: 30, height: 40 })
    await t.send({ action: 'another-zone' })
    expect(t.browser.openOverlay).toHaveBeenCalledWith({ panel: 'capture', translate: true })
  })

  it('installs nothing for the text window opened from a private window', async () => {
    const window = new TextTranslateWindow({
      trusted: new Set(),
      memoryPath: '/nonexistent/window.json',
      workAreas: () => [],
      locked: () => false,
      create: () => ({ webContentsId: 1, isDestroyed: () => false, focus() {}, show() {}, reload() {}, setPinned() {}, onClosed() {}, onReady() {} }) as unknown as TextWindow
    })
    setTextWindow(window)
    const t = setup()
    window.open('', null, true)
    expect(await t.send({ action: 'install', from: 'de', to: 'fr' })).toMatchObject({ ok: false })
    expect(t.translator.installPairs).not.toHaveBeenCalled()
    window.open()
    await t.send({ action: 'install', from: 'de', to: 'fr' })
    expect(t.translator.installPairs).toHaveBeenCalledTimes(1)
    setTextWindow(null)
  })
})
