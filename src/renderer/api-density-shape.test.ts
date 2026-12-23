// @vitest-environment happy-dom
// A surface that draws a snapshot (`useSnapshot`) puts the chosen density and shape on its document, where density-shape.css reads them.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { installBridge, mount, settle, type Mounted } from './dom.test-support'
import { useSnapshot } from './api'

const snapshot = (look: { density?: 'compact' | 'airy'; shape?: 'sharp' } = {}): UiSnapshot => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  return { state: { ...state, settings: { ...state.settings, ...look } }, runtime: { tabs: {} }, extensions: [], downloads: [], platform: 'darwin' } as unknown as UiSnapshot
}
const attributes = (): (string | null)[] => ['data-density', 'data-shape'].map((name) => document.documentElement.getAttribute(name))

function Surface() {
  useSnapshot()
  return null
}

let mounted: Mounted | null = null
afterEach(async () => {
  mounted?.unmount()
  mounted = null
  await settle()
})

describe('the density and shape of a surface', () => {
  it('are put on the document from the snapshot, and taken off when they go back to the defaults', async () => {
    let push: (next: UiSnapshot) => void = () => undefined
    installBridge({
      getSnapshot: () => Promise.resolve(snapshot({ density: 'compact', shape: 'sharp' })),
      onSnapshot: (listener: (next: UiSnapshot) => void) => {
        push = listener
        return () => undefined
      }
    })
    mounted = mount(createElement(Surface))
    await settle()
    expect(attributes()).toEqual(['compact', 'sharp'])
    act(() => push(snapshot()))
    expect(attributes()).toEqual([null, null])
  })
})
