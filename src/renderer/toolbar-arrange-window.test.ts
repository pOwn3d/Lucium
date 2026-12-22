// The window says which bar may be arranged, drawn for real: every window but a private one, which writes no setting.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, arrange: [] as unknown[] }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))
vi.mock('./Sidebar', () => ({ FLOATING: false, Sidebar: () => null }))
vi.mock('./Toolbar', () => ({
  Toolbar: (props: { arrange?: boolean }) => {
    holder.arrange.push(props.arrange)
    return null
  }
}))

import { App } from './App'

beforeEach(() => {
  vi.stubGlobal('window', { lucium: {}, matchMedia: () => ({ matches: false }) })
  holder.arrange = []
})
afterEach(() => vi.unstubAllGlobals())

const arranged = (isPrivate: boolean): unknown[] => {
  const state = createInitialState({ now: 1, newId: () => 'id' })
  holder.snapshot = { state, runtime: { tabs: {}, canGoBack: false, canGoForward: false }, platform: 'darwin', private: isPrivate }
  holder.arrange = []
  renderToStaticMarkup(createElement(App))
  return holder.arrange
}

describe('the toolbar of the window', () => {
  it('can be arranged by dragging, except in a private window', () => {
    expect(arranged(false)).toEqual([true])
    expect(arranged(true)).toEqual([false])
  })
})
