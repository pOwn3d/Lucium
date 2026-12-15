// The panel of the certificate sheet: the interface may ask for it (it carries nothing, the main process reads the page on screen), a private window may open
// it (it reads a page and keeps nothing), the lock may not, and it is centred on the page area like the other sheets.

import { describe, expect, it, vi } from 'vitest'
import { canOpenWhileLocked } from '@shared/lock'
import { defaultSettings, type Settings } from '@shared/model'
import { canOpenInPrivate } from '@shared/private-window'
import { createInitialState } from '@shared/sidebar'
import { PANEL_PLACEMENT } from '@shared/panel-scale'
import { PAGE_CENTRED_PANELS } from '@shared/frame-layout'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))

const { validOverlay } = await import('./ipc')
const store = { get: () => ({ ...createInitialState({ now: 0, newId: () => 'x' }), settings: { ...defaultSettings() } as Settings }) }

describe('the certificate panel', () => {
  it('is accepted from the interface, whatever else the request carries (nothing is read from it)', () => {
    expect(validOverlay({ panel: 'certificate' }, store)).toBe(true)
    expect(validOverlay({ panel: 'certificate', url: 'https://autre.test/' }, store)).toBe(true)
  })

  it('opens in a private window, not over the lock screen, and is centred on the page area', () => {
    expect(canOpenInPrivate('certificate')).toBe(true)
    expect(canOpenWhileLocked('certificate', true)).toBe(false)
    expect(PANEL_PLACEMENT.certificate).toBe('centred')
    expect(PAGE_CENTRED_PANELS.has('certificate')).toBe(true)
  })
})
