// The JSON formatter is a function that is off by default: switched off, its panel does not open (neither the interface's request nor a shortcut or a
// menu: `validOverlay` and `openOverlay` each refuse it), and its entry is not in the File menu. Switched on, a private window may open it, the lock may not.

import { describe, expect, it, vi } from 'vitest'
import { canOpenWhileLocked } from '@shared/lock'
import { defaultSettings, type Settings } from '@shared/model'
import { canOpenInPrivate } from '@shared/private-window'
import { createInitialState } from '@shared/sidebar'
import { setLanguage, t } from '@shared/i18n'
import { PANEL_PLACEMENT } from '@shared/panel-scale'

// ipc.ts and browser.ts reach Electron only when a message arrives or a method runs.
vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))

const { validOverlay } = await import('./ipc')
const { Browser } = await import('./browser')
const { webToolsJsonItems } = await import('./web-tools-menu')
const methods = Browser.prototype as unknown as Record<string, (this: unknown, ...args: unknown[]) => unknown>

const stateWith = (jsonFormatter: boolean) => ({ ...createInitialState({ now: 0, newId: () => 'x' }), settings: { ...defaultSettings(), jsonFormatter } as Settings })
const storeWith = (jsonFormatter: boolean) => ({ get: () => stateWith(jsonFormatter) })

describe('the setting', () => {
  it('is off by default', () => {
    expect(defaultSettings().jsonFormatter).toBe(false)
  })
})

describe('validOverlay (the request of the interface)', () => {
  it('accepts the panel while the function is on', () => {
    expect(validOverlay({ panel: 'json' }, storeWith(true))).toBe(true)
  })

  it('refuses the panel while the function is off', () => {
    expect(validOverlay({ panel: 'json' }, storeWith(false))).toBe(false)
  })
})

describe('openOverlay (a shortcut, a menu, whoever asks)', () => {
  /** The part of a window the overlay touches; whatever else it calls does nothing. */
  function windowWith(jsonFormatter: boolean, isPrivate = false) {
    const shown: unknown[] = []
    const base: Record<string | symbol, unknown> = {
      store: storeWith(jsonFormatter),
      tooltipWindow: { hide() {} },
      zapping: false,
      overlayRequest: null,
      isPrivate: () => isPrivate,
      openOverlay: methods['openOverlay'],
      overlay: { setVisible() {}, webContents: { focus() {}, send: (_channel: string, request: unknown) => void shown.push(request) } },
      publishQueue: { flush() {} }
    }
    return { self: new Proxy(base, { get: (target, name) => (name in target ? target[name] : () => undefined) }), shown }
  }

  it('opens the panel while the function is on', () => {
    const on = windowWith(true)
    methods['openOverlay']!.call(on.self, { panel: 'json' })
    expect(on.shown).toEqual([{ panel: 'json' }])
  })

  it('opens nothing while the function is off', () => {
    const off = windowWith(false)
    methods['openOverlay']!.call(off.self, { panel: 'json' })
    expect(off.shown).toEqual([])
  })

  it('opens it in a private window too (it keeps nothing)', () => {
    const on = windowWith(true, true)
    methods['openOverlay']!.call(on.self, { panel: 'json' })
    expect(on.shown).toEqual([{ panel: 'json' }])
  })
})

describe('the Tools menu', () => {
  const items = (jsonFormatter: boolean) => {
    const browser = { openOverlay: vi.fn() }
    const built = webToolsJsonItems({ browser, store: storeWith(jsonFormatter), acc: () => undefined, page: null, facts: {}, report: () => () => undefined, private: false } as never)
    return { built, browser }
  }

  it('has no entry while the function is off', () => {
    setLanguage('fr')
    expect(items(false).built.map((item) => item.label)).not.toContain(t('json-panel.titre'))
  })

  it('has the entry while it is on, and the entry opens the panel (with no page needed)', () => {
    setLanguage('fr')
    const { built, browser } = items(true)
    const entry = built.find((item) => item.label === t('json-panel.titre'))
    expect(entry).toBeDefined()
    expect(entry?.enabled).not.toBe(false)
    ;(entry?.click as () => void)()
    expect(browser.openOverlay).toHaveBeenCalledWith({ panel: 'json' })
  })
})

describe('where the panel may open', () => {
  it('opens in a private window, never over the lock screen, centred', () => {
    expect(canOpenInPrivate('json')).toBe(true)
    expect(canOpenWhileLocked('json', true)).toBe(false)
    expect(canOpenWhileLocked('json', false)).toBe(true)
    expect(PANEL_PLACEMENT.json).toBe('centred')
  })
})
