// The bubble of « Traduire la sélection » (shell/browser-downloads.ts `translateSelection`): under way, then the result; never opened again once closed.

import { describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { OverlayRequest } from '@shared/ipc'
import { BrowserDownloads } from './browser-downloads'
import { BrowserTranslate } from './browser-translate'
import { fakeBrowser } from './browser-fake.test-support'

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
    expect((await run({ ok: false, message: 'pas de modèle' })).at(-1)).toEqual({ panel: 'translateselection', anchor, error: 'pas de modèle' })
  })

  it('is not opened again once closed', async () => {
    expect(await run({ ok: true, text: 'le chat' }, true)).toHaveLength(1)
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
