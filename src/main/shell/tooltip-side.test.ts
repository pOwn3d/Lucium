// Where the tooltip capsule opens (mock-up W01): under its control, beside a tile of the collapsed sidebar, or beside the pointer. Over a fake window.

import { describe, expect, it, vi } from 'vitest'
import { TOOLTIP, type TooltipRequest } from '@shared/ipc'

/** What the page answers: the size the capsule takes once written. */
const drawn = vi.hoisted(() => ({ size: { width: 120, height: 24 } }))
const placed = vi.hoisted(() => [] as Array<{ x: number; y: number; width: number; height: number }>)
vi.mock('electron', () => {
  class FakeWindow {
    readonly webContents = { setWindowOpenHandler: () => undefined, on: () => undefined, executeJavaScript: async () => drawn.size }
    isDestroyed = (): boolean => false
    isMinimized = (): boolean => false
    isVisible = (): boolean => true
    setIgnoreMouseEvents = (): void => undefined
    loadURL = async (): Promise<void> => undefined
    getContentBounds = () => ({ x: 0, y: 0, width: 1200, height: 800 })
    setBounds = (bounds: { x: number; y: number; width: number; height: number }): void => void placed.push(bounds)
    showInactive = (): void => undefined
    hide = (): void => undefined
    destroy = (): void => undefined
  }
  return { BrowserWindow: FakeWindow, screen: { getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1600, height: 1000 } }) } }
})

const { TooltipWindow } = await import('./tooltip')
const { BrowserWindow } = await import('electron')

/** Where the capsule's window goes for a request in a window of 1200 x 800, the capsule 120 px wide. */
async function placedFor(extra: Partial<TooltipRequest> = {}): Promise<{ x: number; y: number }> {
  placed.length = 0
  await new TooltipWindow(new BrowserWindow() as never).show({ text: 'WhatsApp · 12 non lus', x: 1150, y: 60, ...extra })
  return placed[0]!
}

describe('the side the tooltip opens on', () => {
  it('opens right of the pointer when no side is asked for', async () => {
    expect((await placedFor()).x).toBe(1150 + TOOLTIP.offsetX - TOOLTIP.shadow)
  })

  it('opens beside a tile, centred on its height', async () => {
    const y = 60 - TOOLTIP.height / 2 - TOOLTIP.shadow
    expect(await placedFor({ side: 'left' })).toMatchObject({ x: 1150 - TOOLTIP.offsetY - 120 - TOOLTIP.shadow, y })
    expect(await placedFor({ side: 'right', x: 52 })).toMatchObject({ x: 52 + TOOLTIP.offsetY - TOOLTIP.shadow, y })
  })

  it('opens 6 px under a control, centred on it, and stays on the screen', async () => {
    expect(await placedFor({ side: 'under', x: 600, top: 30 })).toMatchObject({ x: 600 - 60 - TOOLTIP.shadow, y: 60 + 6 - TOOLTIP.shadow })
    expect((await placedFor({ side: 'under', x: 1595, top: 30 })).x).toBe(1600 - 120 - TOOLTIP.shadow * 2)
    expect((await placedFor({ side: 'under', x: 0, top: 30 })).x).toBe(0)
  })

  it('opens above a control at the foot of the window, where it would fall off under it', async () => {
    expect((await placedFor({ side: 'under', x: 600, y: 790, top: 760 })).y).toBe(760 - 6 - TOOLTIP.height - TOOLTIP.shadow)
  })

  it('opens over the foot of the sidebar, centred on its button', async () => {
    expect(await placedFor({ side: 'above', x: 600, y: 700 })).toMatchObject({ x: 600 - 60 - TOOLTIP.shadow, y: 700 - TOOLTIP.offsetY - TOOLTIP.height - TOOLTIP.shadow })
  })

  it('makes room for a text that goes on under itself, and still ends above its control', async () => {
    drawn.size = { width: 340, height: 56 }
    try {
      const at = await placedFor({ side: 'above', x: 600, y: 700 })
      expect(at).toMatchObject({ y: 700 - TOOLTIP.offsetY - 56 - TOOLTIP.shadow, width: 340 + TOOLTIP.shadow * 2, height: 56 + TOOLTIP.shadow * 2 })
      expect((await placedFor({ side: 'left' })).y).toBe(60 - 28 - TOOLTIP.shadow)
    } finally {
      drawn.size = { width: 120, height: 24 }
    }
  })
})
