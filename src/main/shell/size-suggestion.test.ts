import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { SUGGESTION_LAYER, suggestionBounds } from '@shared/suggestion-layer'
import { PANEL_PLACEMENT } from '@shared/panel-scale'
import { defaultSettings } from '@shared/model'
import { createInitialState } from '@shared/sidebar'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { validOverlay } = await import('./ipc')

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const store = { get: () => ({ ...createInitialState({ now: 0, newId: () => 'x' }), settings: defaultSettings() }) }

// SPEC § 19.5: « Place : en bas au centre de la zone de page, pas au bas de la barre latérale ».
describe('the size suggestion at the bottom centre of the page area (SPEC § 19.5)', () => {
  it('is centred on the page area, not on the window, whatever the sidebar leaves of it', () => {
    const stage = { x: 260, y: 8, width: 1000, height: 700 }
    const box = suggestionBounds(stage, 1)
    expect(box.x + box.width / 2).toBe(stage.x + stage.width / 2)
    expect(box.x).toBeGreaterThanOrEqual(stage.x)
    // With the sidebar at the other side the area starts at 0 and the layer follows it.
    expect(suggestionBounds({ ...stage, x: 12 }, 1).x).toBe(box.x - 248)
  })
  it('sits at the bottom of the area, above its edge, and follows the zoom of the interface', () => {
    const stage = { x: 0, y: 0, width: 1200, height: 800 }
    const box = suggestionBounds(stage, 1)
    expect(box.y + box.height).toBe(stage.height - SUGGESTION_LAYER.bottom)
    const zoomed = suggestionBounds(stage, 1.5)
    expect(zoomed.width).toBe(Math.round(SUGGESTION_LAYER.width * 1.5))
    expect(zoomed.y + zoomed.height).toBe(stage.height - Math.round(SUGGESTION_LAYER.bottom * 1.5))
  })
  it('never exceeds a narrow or short area', () => {
    const box = suggestionBounds({ x: 100, y: 50, width: 300, height: 90 }, 1)
    expect(box.width).toBe(300)
    expect(box.height).toBe(90)
    expect(box.y).toBeLessThan(50 + 90)
  })
  it('is a placed layer the layout sizes itself, drawn by the overlay and not by the foot of the sidebar', () => {
    expect(PANEL_PLACEMENT.suggestion).toBe('placed')
    expect(read('./browser-layout.ts')).toContain("if (request.panel === 'suggestion') return suggestionBounds(stage, this.k())")
    const overlay = read('./browser-overlay.ts')
    expect(overlay).toContain("this.openOverlay({ panel: 'suggestion', kind })")
    expect(overlay).not.toMatch(/showToast\(t\(kind === 'wide'/)
    expect(read('../../renderer/OverlayHost.tsx')).toContain("case 'suggestion':")
    // Not modal: the page stays usable around it, and it does not take the keyboard from the page.
    expect(read('../../renderer/OverlayHost.tsx')).not.toMatch(/const MODAL = new Set[^\n]*'suggestion'/)
    expect(overlay).toContain("request.panel !== 'permission' && request.panel !== 'suggestion'")
  })
  it('is asked by the main process only: the interface cannot forge it', () => {
    expect(validOverlay({ panel: 'suggestion', kind: 'wide' }, store)).toBe(false)
  })
  it('waits for a sheet or a dialog, and for the whole first session, and a second one is not shown while one is on screen', () => {
    const overlay = read('./browser-overlay.ts')
    // `overlayRequest !== null` is also true while the suggestion itself is open: one at a time.
    expect(overlay).toMatch(/busy: \(\) => this\.overlayRequest !== null \|\| isFirstSession\(\)/)
  })
})
