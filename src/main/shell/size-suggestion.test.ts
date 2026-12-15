import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { PANEL_PLACEMENT } from '@shared/panel-scale'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'
import { oneLine, MESSAGE_LINE_MAX } from '@shared/message-queue'
import { fr } from '@shared/i18n-fr'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { validOverlay } = await import('./ipc')

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const store = { get: () => ({ ...createInitialState({ now: 0, newId: () => 'x' }), settings: defaultSettings() }) }

// Design answers of 15 December (SPEC § 23, 4): « La suggestion de taille des panneaux va avec les autres messages, en bas à gauche (plus de surface à part). »
describe('the size suggestion is one of the messages (bottom left), not a surface of its own', () => {
  const overlay = read('./browser-overlay.ts')
  it('is shown through the notice of the window, with the words of the two notices and its « Régler… » button', () => {
    expect(overlay).toContain("this.showToast(t(kind === 'wide' ? 'panel-size.notice-petits' : 'panel-size.notice-grands')")
    expect(overlay).toContain("label: t('panel-size.regler')")
    expect(overlay).toContain("this.openOverlay({ panel: 'settings', pane: 'appearance', anchor: 'panelsize' })")
    expect(overlay).not.toContain("panel: 'suggestion'")
  })
  it('has no layer any more: no placement, no bounds, no case in the host of the overlay', () => {
    expect(Object.keys(PANEL_PLACEMENT)).not.toContain('suggestion')
    expect(read('./browser-layout.ts')).not.toContain('suggestionBounds')
    expect(read('../../renderer/OverlayHost.tsx')).not.toMatch(/SizeSuggestion|case 'suggestion'/)
    expect(read('../../shared/ipc.ts')).not.toContain("panel: 'suggestion'")
  })
  it('is not forged by the interface', () => {
    expect(validOverlay({ panel: 'suggestion', kind: 'wide' }, store)).toBe(false)
  })
  it('waits for a sheet or a dialog, for the whole first session, and for the message on screen: one at a time', () => {
    expect(overlay).toMatch(/busy: \(\) => this\.overlayRequest !== null \|\| this\.toast !== null \|\| isFirstSession\(\)/)
  })
  it('says each notice on one line of a message', () => {
    for (const key of ['panel-size.notice-petits', 'panel-size.notice-grands'] as const) {
      expect(oneLine(fr[key]).length).toBeLessThanOrEqual(MESSAGE_LINE_MAX)
      expect(oneLine(fr[key])).toBe(fr[key])
    }
  })
})
