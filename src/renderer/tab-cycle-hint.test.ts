// @vitest-environment happy-dom
// The count behind the reminder of the keys of ⌃Tab: one more at each opening, nothing at all from a private window.

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const holder = vi.hoisted(() => ({ private: false }))
vi.mock('./api', () => ({ api: () => ({ onCycleIndex: () => () => {} }), useSnapshot: () => ({ platform: 'darwin', private: holder.private, state: { spaces: [], activeSpaceId: '' } }) }))

import { TabCycle } from './TabCycle'

const open = (): void => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  act(() => root.render(createElement(TabCycle, { cards: [], index: 0 })))
  act(() => root.unmount())
  host.remove()
}

beforeEach(() => window.localStorage.clear())

describe('the openings of ⌃Tab', () => {
  it('are counted up to three in an ordinary window', () => {
    holder.private = false
    for (const expected of ['1', '2', '3', '3']) {
      open()
      expect(window.localStorage.getItem('lucium.tabCycleUses')).toBe(expected)
    }
  })

  it('leave nothing behind from a private window', () => {
    holder.private = true
    open()
    expect(window.localStorage.length).toBe(0)
  })
})
