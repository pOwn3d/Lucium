// The bubble of « Traduire la sélection » (shell/browser-downloads.ts `translateSelection`): under way, then the result; never opened again once closed.

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import { BrowserDownloads } from './browser-downloads'
import { BrowserTranslate } from './browser-translate'
import { fakeBrowser } from './browser-fake.test-support'
import { setTextWindow } from './text-translate-window'

vi.mock('electron', async () => (await import('../engine/electron-page.test-support')).electronStub())

function run(result: unknown, closed = false) {
  const opened: OverlayRequest[] = []
  const fake = fakeBrowser({
    translatorAccess: { get: () => ({ translateSelection: async () => result }) },
    translatePageOf: () => ({ id: 'tab-1' }),
    toCss: (bounds: unknown) => bounds,
    openOverlay: (request: OverlayRequest) => void opened.push(request),
    currentOverlay: () => (closed ? null : opened.at(-1))
  })
  const done = BrowserDownloads.prototype.translateSelection.call(fake.self as unknown as BrowserDownloads, 'tab-1', 'the cat', { x: 12.4, y: 30 })
  return done.then(() => opened)
}

const anchor = { x: 12, y: 30, width: 1, height: 1 }

describe('the bubble of « Traduire la sélection »', () => {
  it('names the languages of the translation', async () => {
    expect((await run({ ok: true, text: 'le chat', from: 'en', to: 'fr' })).at(-1)).toMatchObject({ from: 'en', to: 'fr' })
  })

  it('says it is under way at the place of the click, then shows the translation', async () => {
    expect(await run({ ok: true, text: 'le chat' })).toEqual([
      { panel: 'translateselection', anchor },
      { panel: 'translateselection', anchor, text: 'le chat' }
    ])
  })

  it('shows why there is no translation', async () => {
    expect((await run({ ok: false, message: 'pas de modèle', cause: 'install' })).at(-1)).toEqual({ panel: 'translateselection', anchor, error: 'pas de modèle', cause: 'install' })
  })

  it('is not opened again once closed', async () => {
    expect(await run({ ok: true, text: 'le chat' }, true)).toHaveLength(1)
  })
})

describe('« Choisir la langue… » and « Installer… » of the bubble', () => {
  const press = async (over: { panel?: string; window?: boolean; selected?: boolean } = {}) => {
    const { panel = 'translateselection', window = true, selected = true } = over
    const opened: unknown[][] = []
    setTextWindow(window ? ({ open: (...args: unknown[]) => void opened.push(args) } as never) : null)
    const closed = vi.fn()
    const said = vi.fn()
    let shown = 'translateselection'
    const fake = fakeBrowser({
      lastSelection: null,
      translatorAccess: { get: () => ({ translateSelection: async () => ({ ok: false, message: 'pas de modèle', cause: 'install' }) }) },
      translatePageOf: () => ({ id: 'tab-1' }),
      toCss: (bounds: unknown) => bounds,
      openOverlay: () => undefined,
      currentOverlay: () => ({ panel: shown }),
      closeOverlay: closed,
      showToast: said,
      isPrivate: () => true,
      store: { get: () => ({ activeSpaceId: 'space-1' }) }
    })
    const self = fake.self as unknown as BrowserDownloads
    if (selected) {
      // The bubble that keeps the selection, as « Traduire la sélection » leaves it.
      fake.self['currentOverlay'] = () => null
      await BrowserDownloads.prototype.translateSelection.call(self, 'tab-1', 'the cat', { x: 1, y: 2 })
      fake.self['currentOverlay'] = () => ({ panel: shown })
    }
    shown = panel
    BrowserDownloads.prototype.openSelectionWindow.call(self)
    setTextWindow(null)
    return { opened, closed, said }
  }

  it('closes the bubble and opens the window of the text with the selection, private like this window, in its space', async () => {
    const { opened, closed } = await press()
    expect(opened).toEqual([['the cat', null, true, 'space-1']])
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('does nothing without a selection, or once the bubble is gone', async () => {
    for (const over of [{ selected: false }, { panel: 'downloads' }]) {
      const { opened, closed, said } = await press(over)
      expect(opened).toEqual([])
      expect(closed).not.toHaveBeenCalled()
      expect(said).not.toHaveBeenCalled()
    }
  })

  it('says it when there is no window to open, and keeps the bubble', async () => {
    const { closed, said } = await press({ window: false })
    expect(said).toHaveBeenCalledWith(t('translate.unavailable'))
    expect(closed).not.toHaveBeenCalled()
  })
})

describe('the notice of macOS’s translation', () => {
  it.each([
    [true, 'translate.system-notice-selection'],
    [false, 'translate.system-notice']
  ] as const)('names what was translated (a selection: %s)', (selection, key) => {
    const fake = fakeBrowser()
    BrowserTranslate.prototype.translationNotice.call(fake.self as unknown as BrowserTranslate, selection)
    expect(fake.calls.find((call) => call.name === 'showToast')?.args[0]).toBe(t(key))
  })
})
