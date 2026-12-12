// @vitest-environment happy-dom
// The annotation sheet, mounted: dragging the thumbnail asks the main process for the file drag, with the capture's id and the picture drawn.
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import type { LuciumApi } from '@shared/ipc'
import { mount, settle } from './dom.test-support'
import { AnnotateSheet } from './AnnotateSheet'

describe('the thumbnail of a capture', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('starts the drag through the main process, not as a drag of the page', async () => {
    // This document loads no picture and draws nothing: both are played.
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null
        #src = ''
        get src() {
          return this.#src
        }
        set src(value: string) {
          this.#src = value
          queueMicrotask(() => this.onload?.())
        }
      }
    )
    const context = new Proxy({}, { get: () => () => undefined, set: () => true })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob([new Uint8Array([1, 2, 3])])))
    const annotateDone = vi.fn(async () => ({ ok: true as const }))
    ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = { annotateDone, annotateImage: async () => 'data:image/png;base64,AA==', closeOverlay: vi.fn(), onSnapshot: () => () => undefined, getSnapshot: () => new Promise(() => undefined) }

    const mounted = mount(createElement(AnnotateSheet, { id: 'capture-1', width: 100, height: 80 }))
    await settle()
    const thumbnail = mounted.container.querySelector<HTMLImageElement>('img.annotate-drag')!
    expect(thumbnail.alt).toBe(t('annotate-sheet.faire-glisser-la-capture'))
    const drag = new Event('dragstart', { bubbles: true, cancelable: true })
    thumbnail.dispatchEvent(drag)
    await settle()
    expect(drag.defaultPrevented).toBe(true)
    expect(annotateDone.mock.calls).toEqual([[{ id: 'capture-1', action: 'drag', png: new Uint8Array([1, 2, 3]) }]])
    mounted.unmount()
  })
})
