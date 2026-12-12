// @vitest-environment happy-dom
// The script of the layer of the panels, run as its document runs it. The main process sends a panel as soon as the page has loaded (the sheet of
// a first launch), which can be before the interface is mounted: what is checked is that such a panel is drawn all the same.

import { act } from 'react'
import { describe, expect, it } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'
import { installBridge, settle } from './dom.test-support'

describe('a panel asked for before the layer is mounted', () => {
  it('is drawn once it is', async () => {
    document.body.innerHTML = '<div id="root"></div>'
    const listeners = new Set<(request: OverlayRequest | null) => void>()
    installBridge({
      onShowOverlay: (listener: (request: OverlayRequest | null) => void) => {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      }
    })
    await import('./overlay')
    // The page has loaded and nothing is drawn yet.
    expect(document.getElementById('root')!.childElementCount).toBe(0)
    for (const listener of [...listeners]) listener({ panel: 'firstlaunch' })
    await settle(() => new Promise<void>((done) => setTimeout(done, 0)))
    await act(async () => undefined)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
