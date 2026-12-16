// @vitest-environment happy-dom
// The page of the view of the messages (messages.tsx), mounted: the live region is on the page before the message arrives in it, and an empty stack
// never tells its size to the main process.

import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const page = vi.hoisted(() => ({
  element: null as unknown,
  snapshot: null as { toast: Record<string, unknown> | null } | null,
  turns: [] as unknown[][],
  sizes: [] as { width: number; height: number }[],
  resized: null as (() => void) | null
}))
vi.mock('./root', () => ({ mountRoot: (element: unknown) => void (page.element = element) }))
vi.mock('./surface', () => ({ lockDocumentDrops: () => undefined }))
vi.mock('./card-scheme', () => ({ useWindowScheme: () => undefined }))
vi.mock('./api', () => ({
  useSnapshot: () => page.snapshot,
  api: () => ({ toastTurn: (...given: unknown[]) => void page.turns.push(given), tooltip: () => undefined, toastDismiss: () => undefined, toastAction: () => undefined, toastHold: () => undefined, messagesSize: (size: { width: number; height: number }) => void page.sizes.push(size) })
}))

let host: HTMLElement
let root: Root

beforeEach(async () => {
  vi.useFakeTimers()
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        page.resized = callback
      }
      observe(): void {}
      disconnect(): void {}
    }
  )
  // No layout here: a stack with a message is 300 x 40, an empty one is nothing.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const filled = this.childElementCount > 0
    return { width: filled ? 300 : 0, height: filled ? 40 : 0 } as DOMRect
  })
  page.sizes = []
  page.turns = []
  page.snapshot = { toast: { id: 1, message: 'Onglet archivé' } }
  await import('./messages')
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/** The page again with what the snapshot says now. A fresh element each time, so that React draws it again. */
const draw = async (): Promise<void> => {
  const { cloneElement } = await import('react')
  act(() => root.render(cloneElement(page.element as Parameters<typeof cloneElement>[0]) as ReactNode))
}
const resize = (): void => act(() => page.resized?.())

describe('the page of the view of the messages', () => {
  it('puts the live region on the page empty, then the message inside it', async () => {
    await draw()
    const region = host.querySelector('.lu-messages[aria-live="polite"]')!
    expect(region).not.toBeNull()
    expect(region.childElementCount).toBe(0)
    act(() => void vi.advanceTimersByTime(100))
    expect(host.querySelector('.lu-messages')).toBe(region)
    expect(region.querySelector('.lu-message[role="status"]')!.textContent).toContain('Onglet archivé')
  })

  it('tells the size of a stack that holds a message, never of an empty one', async () => {
    await draw()
    expect(page.sizes).toEqual([])
    act(() => void vi.advanceTimersByTime(100))
    resize()
    expect(page.sizes).toEqual([{ width: 340, height: 76 }])
    page.snapshot = { toast: null }
    await draw()
    resize()
    expect(page.sizes).toEqual([{ width: 340, height: 76 }])
  })
})

describe('the buttons of a card with another behind it (board B15)', () => {
  it('« Message suivant » and « Plus tard » each reach the main process with the number of the card', async () => {
    page.snapshot = { toast: { id: 7, message: 'Fenêtre bloquée', detail: 'Détail', action: 'Voir', durationMs: 10_000, waiting: { current: 1, total: 2 } } }
    await draw()
    act(() => void vi.advanceTimersByTime(100))
    const press = async (key: 'messages.suivant' | 'messages.plus-tard'): Promise<void> => {
      const { t } = await import('@shared/i18n')
      const found = [...host.querySelectorAll('button')].find((button) => button.textContent === t(key))!
      act(() => found.click())
    }
    await press('messages.suivant')
    await press('messages.plus-tard')
    expect(page.turns).toEqual([[7, 'next'], [7, 'later']])
  })
})
