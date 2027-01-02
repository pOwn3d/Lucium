// The window of the tooltip capsule is a process of its own: it goes after a minute without a tooltip, and comes back with the next one.
// Run over a fake of Electron's window.

import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const made = vi.hoisted(() => [] as Array<{ visible: boolean; destroyed: boolean; destroy: () => void; options?: { webPreferences?: { backgroundThrottling?: boolean } } }>)
const scripts = vi.hoisted(() => [] as string[])
vi.mock('electron', () => {
  class FakeWindow {
    visible = false
    destroyed = false
    readonly webContents = { setWindowOpenHandler: () => undefined, on: () => undefined, executeJavaScript: async (script: string) => (scripts.push(script), { width: 120, height: 24 }) }
    constructor(readonly options?: { webPreferences?: { backgroundThrottling?: boolean } }) {
      made.push(this)
    }
    isDestroyed = (): boolean => this.destroyed
    isMinimized = (): boolean => false
    isVisible = (): boolean => this.visible
    setIgnoreMouseEvents = (): void => undefined
    loadURL = async (): Promise<void> => undefined
    getContentBounds = () => ({ x: 0, y: 0, width: 1200, height: 800 })
    setBounds = (): void => undefined
    showInactive = (): void => {
      this.visible = true
    }
    hide = (): void => {
      this.visible = false
    }
    destroy = (): void => {
      this.destroyed = true
    }
  }
  return { BrowserWindow: FakeWindow, screen: { getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1600, height: 1000 } }) } }
})

const { TooltipWindow, TOOLTIP_IDLE_CLOSE_MS, TOOLTIP_PAGE } = await import('./tooltip')
const { AA_TEXT, contrastRatio } = await import('@shared/contrast')
const { BrowserWindow } = await import('electron')
const { TOOLTIP } = await import('@shared/ipc')
const { MEDIA_BUBBLE } = await import('@shared/media-player')

const parent = (): never => {
  const window = new BrowserWindow() as unknown as { visible: boolean }
  window.visible = true
  return window as never
}
const request = { text: 'Nouvel onglet', x: 10, y: 10 }

beforeEach(() => {
  made.length = 0
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

describe('a capsule with a second line', () => {
  it('opens above its control by its whole height when there is no room under it', async () => {
    const { placeTooltip } = await import('./tooltip')
    const box = { x: 0, y: 0, width: 1200, height: 800 }
    const at = { text: 'a', x: 600, y: 790, side: 'under' as const, top: 762 }
    expect(placeTooltip(at, 100, box, box).y - placeTooltip({ ...at, detail: 'b' }, 100, box, box).y).toBe(16)
  })
})

describe('the capsule of the media player', () => {
  it('opens at its own distance from the pointer', async () => {
    const { placeTooltip } = await import('./tooltip')
    const box = { x: 0, y: 0, width: 1200, height: 800 }
    const at = { text: 'a', x: 100, y: 100 }
    expect(placeTooltip({ ...at, variant: 'media' }, 100, box, box).x - placeTooltip(at, 100, box, box).x).toBe(MEDIA_BUBBLE.offsetX - TOOLTIP.offsetX)
    expect(MEDIA_BUBBLE.offsetX).not.toBe(TOOLTIP.offsetX)
  })
})

describe('the window of the tooltip', () => {
  // A hidden page is slowed down by the system: on a loaded machine the capsule was drawn seconds late.
  it('does not let its page be throttled while it is hidden', async () => {
    const tooltip = new TooltipWindow(parent())
    await tooltip.show(request)
    expect(made.at(-1)!.options?.webPreferences?.backgroundThrottling).toBe(false)
  })

  it('goes a minute after the tooltip was last hidden, and a new one is made for the next tooltip', async () => {
    const tooltip = new TooltipWindow(parent())
    await tooltip.show(request)
    const first = tooltip.current()
    expect(first?.isVisible()).toBe(true)
    tooltip.hide()
    vi.advanceTimersByTime(TOOLTIP_IDLE_CLOSE_MS - 1)
    expect(tooltip.current()).toBe(first)
    vi.advanceTimersByTime(1)
    expect(first?.isDestroyed()).toBe(true)
    expect(tooltip.current()).toBeNull()
    await tooltip.show(request)
    expect(tooltip.current()).not.toBe(first)
    expect(tooltip.current()?.isVisible()).toBe(true)
  })

  it('stays while tooltips keep coming: each one starts the minute again', async () => {
    const tooltip = new TooltipWindow(parent())
    await tooltip.show(request)
    const first = tooltip.current()
    tooltip.hide()
    vi.advanceTimersByTime(TOOLTIP_IDLE_CLOSE_MS - 1000)
    await tooltip.show(request)
    vi.advanceTimersByTime(TOOLTIP_IDLE_CLOSE_MS)
    // Shown, it is never closed under the pointer.
    expect(tooltip.current()).toBe(first)
    tooltip.hide()
    vi.advanceTimersByTime(TOOLTIP_IDLE_CLOSE_MS)
    expect(tooltip.current()).toBeNull()
  })

  it('only forgets a window its parent took with it', async () => {
    const tooltip = new TooltipWindow(parent())
    await tooltip.show(request)
    const first = made.at(-1)!
    tooltip.hide()
    first.destroyed = true
    first.destroy = () => {
      throw new Error('Object has been destroyed')
    }
    expect(() => vi.advanceTimersByTime(TOOLTIP_IDLE_CLOSE_MS)).not.toThrow()
    expect(tooltip.current()).toBeNull()
  })

  it('counts nothing before a first tooltip', () => {
    const tooltip = new TooltipWindow(parent())
    tooltip.hide()
    expect(vi.getTimerCount()).toBe(0)
  })

  // Written by the main process, like the page of the drop zones: its own style and its one script, nothing loaded.
  it('gives its page a policy that loads nothing', () => {
    const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(TOOLTIP_PAGE)?.[1]
    expect(policy).toBe("default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'")
    // Before the style and the script it governs.
    expect(TOOLTIP_PAGE.indexOf('Content-Security-Policy')).toBeLessThan(TOOLTIP_PAGE.indexOf('<style>'))
  })
})

// The page loads no stylesheet: it writes the colours of the notices out, and they are those of tokens.css.
describe('the colours of the tooltip', () => {
  const tokens = readFileSync(new URL('../../renderer/tokens.css', import.meta.url), 'utf8')
  const token = (name: string): string => new RegExp(`--${name}: ([^;]+);`).exec(tokens)![1]!.toLowerCase()

  it('are those of the notices, in both schemes', () => {
    expect(TOOLTIP_PAGE).toContain(`background: ${token('avis')}`)
    expect(TOOLTIP_PAGE).toContain(`color: ${token('avis-texte')}`)
    expect(TOOLTIP_PAGE).toContain(`#keys { display: flex; white-space: nowrap; color: ${token('avis-discret')}`)
  })

  // 12 px is small text: the label and the keys need 4.5:1 on the ground of each scheme.
  it('are readable on their ground', () => {
    const grounds = /light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/.exec(token('avis'))!.slice(1)
    for (const ground of grounds) for (const ink of [token('avis-texte'), token('avis-discret')]) expect(contrastRatio(ink, ground)).toBeGreaterThanOrEqual(AA_TEXT)
  })
})

describe('the appearance of the space, on the tooltip', () => {
  it('is given to the page with the text, and empty for a space that follows the application', async () => {
    const tooltip = new TooltipWindow(parent())
    await tooltip.show(request, 'light')
    expect(scripts.at(-1)).toMatch(/, "light"\)$/)
    await tooltip.show(request)
    expect(scripts.at(-1)).toMatch(/, ""\)$/)
    expect(TOOLTIP_PAGE).toContain('document.documentElement.style.colorScheme = scheme')
  })
})
