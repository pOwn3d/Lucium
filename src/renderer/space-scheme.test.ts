// @vitest-environment happy-dom
// Apparence par espace: the surfaces that are windows of their own take the appearance of their space on their root, where tokens.css turns
// `data-theme` into `color-scheme`. The floating layers of a browser window are held by window-scheme.test.ts.

import { act, createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import type { Appearance } from '@shared/theme'
import { mount, type Mounted } from './dom.test-support'
import { CallWindowBand } from './CallWindowBand'

const main = vi.hoisted(() => ({ page: null as unknown, snapshot: null as unknown, call: null as null | ((state: unknown) => void) }))
vi.mock('./root', () => ({ mountRoot: (node: unknown) => void (main.page = node) }))
vi.mock('./api', () => ({
  api: () =>
    new Proxy(
      {
        getSnapshot: () => Promise.resolve(main.snapshot),
        onCallWindowState: (listener: (state: unknown) => void) => {
          main.call = listener
          return () => undefined
        }
      } as Record<string, unknown>,
      { get: (own, name) => own[name as string] ?? (name.toString().startsWith('on') ? () => () => undefined : () => undefined) }
    ),
  useSnapshot: () => null
}))

/** The snapshot of a browser whose one space has this appearance. */
function snapshotOf(appearance: Appearance): UiSnapshot {
  let n = 0
  const ctx = { now: 1, newId: () => `id${++n}` }
  const first = createInitialState(ctx)
  const state = reduce(first, { type: 'space/update', id: first.spaces[0]!.id, patch: { theme: { ...first.spaces[0]!.theme, appearance } } }, ctx)
  return { state } as unknown as UiSnapshot
}

const systemIs = (dark: boolean): void => {
  vi.stubGlobal('matchMedia', () => ({ matches: dark, addEventListener: () => undefined, removeEventListener: () => undefined }))
  window.matchMedia = globalThis.matchMedia
}

let mounted: Mounted | null = null
const scheme = (): string | undefined => document.documentElement.dataset.theme

async function littleWindow(appearance: Appearance): Promise<string | undefined> {
  vi.resetModules()
  history.replaceState(null, '', '/?id=little-1&bar=1')
  main.snapshot = snapshotOf(appearance)
  main.page = null
  await import('./littlearc')
  mounted = mount(main.page as ReactNode as never)
  await act(async () => {})
  return scheme()
}

beforeEach(() => {
  delete document.documentElement.dataset.theme
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the mini window on its command bar', () => {
  it.each([
    ['dark', false, 'dark'],
    ['light', true, 'light'],
    ['auto', true, 'dark'],
    ['auto', false, 'light']
  ] as const)('a space set to %s, system dark: %s, is drawn %s', async (appearance, systemDark, drawn) => {
    systemIs(systemDark)
    expect(await littleWindow(appearance)).toBe(drawn)
  })
})

describe('the band of the call mini window', () => {
  it('takes the appearance it is told, and gives it up when the space follows the application again', () => {
    mounted = mount(createElement(CallWindowBand, { act: () => undefined }))
    act(() => main.call!({ site: 'zoom.us', warning: false, scheme: 'dark' }))
    expect(scheme()).toBe('dark')
    act(() => main.call!({ site: 'zoom.us', warning: false, scheme: 'light' }))
    expect(scheme()).toBe('light')
    act(() => main.call!({ site: 'zoom.us', warning: false }))
    expect(scheme()).toBeUndefined()
  })
})
