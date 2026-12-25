// @vitest-environment happy-dom
// The icon of a row that could not be loaded stands as a letter. When the main process says it may have it now (a tab of a sleeping row was
// opened: engine/site-icons.ts), the row asks for the picture again. Drawn with React, without a window.

import { act, createElement, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'

let push: (snapshot: UiSnapshot) => void = () => undefined
const state = createInitialState({ now: 1, newId: () => 'id' })
const snapshot = (more: Partial<UiSnapshot> = {}): UiSnapshot => ({ state, platform: 'darwin', ...more }) as unknown as UiSnapshot
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
// What the entry of the window mounts is kept instead of drawn; the application itself is not loaded.
const mounted: ReactElement<{ children: ReactElement }>[] = []
vi.mock('./root', () => ({ mountRoot: (tree: ReactElement<{ children: ReactElement }>) => void mounted.push(tree) }))
vi.mock('./App', () => ({ App: () => null }))
vi.mock('./keyboard-layout', () => ({ reportKeyboardLayout: () => undefined }))
vi.mock('./disabled-actions', () => ({ greyDisabledActions: () => undefined }))
window.lucium = {
  getSnapshot: () => new Promise<UiSnapshot>(() => undefined),
  onSnapshot: (listener: (next: UiSnapshot) => void) => {
    push = listener
    return () => undefined
  }
} as unknown as Window['lucium']

const { Favicon } = await import('./SidebarRows')
const { IconRetries } = await import('./icon-retries')

describe('the icon of a row', () => {
  it('is told of the retries in the window that draws the sidebar', async () => {
    const { App } = await import('./App')
    await import('./main')
    expect(mounted).toHaveLength(1)
    expect(mounted[0]?.type).toBe(IconRetries)
    expect(mounted[0]?.props.children.type).toBe(App)
  })

  it('shows a letter when the picture fails, and asks for it again only when the main process says it may have it', async () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    const tab = { url: 'https://journal.example/article', title: 'Journal', faviconUrl: 'https://journal.example/favicon.png' }
    const row = (): ReturnType<typeof createElement> => createElement(IconRetries, null, createElement(Favicon, { tab }))
    await act(async () => root.render(row()))
    const first = host.querySelector('img') as HTMLImageElement
    expect(first).not.toBeNull()
    await act(async () => void first.dispatchEvent(new Event('error')))
    expect(host.querySelector('img')).toBeNull()
    expect(host.querySelector('.monogram')).not.toBeNull()

    // A snapshot that says nothing of the icons changes nothing.
    await act(async () => push(snapshot()))
    await act(async () => root.render(row()))
    expect(host.querySelector('img')).toBeNull()

    await act(async () => push(snapshot({ iconRetries: 1 })))
    const again = host.querySelector('img') as HTMLImageElement
    expect(again?.getAttribute('src')).toBe(first.getAttribute('src'))
    // Refused again: the letter comes back, and stays until the next time.
    await act(async () => void again.dispatchEvent(new Event('error')))
    expect(host.querySelector('img')).toBeNull()
    await act(async () => root.unmount())
  })
})
