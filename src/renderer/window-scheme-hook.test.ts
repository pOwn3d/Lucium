// @vitest-environment happy-dom
// What a floating surface writes on its root: the scheme of its window, which tokens.css turns into `color-scheme`. The hook is run, not read.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'

const shown = vi.hoisted(() => ({ appearance: 'dark' as 'dark' | 'light' | 'auto' }))
vi.mock('./api', () => ({ useSnapshot: () => ({ state: { activeSpaceId: 's', spaces: [{ id: 's', theme: { appearance: shown.appearance } }] } }) }))
vi.mock('./system-dark', () => ({ useSystemDark: () => false }))

const { useWindowScheme } = await import('./card-scheme')

describe('a floating surface', () => {
  it('says the scheme of its window on the root, and follows a change of it', async () => {
    ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const Surface = (): null => (useWindowScheme(), null)
    const root = createRoot(document.createElement('div'))
    await act(async () => root.render(createElement(Surface)))
    expect(document.documentElement.dataset['theme']).toBe('dark')
    shown.appearance = 'light'
    await act(async () => root.render(createElement(Surface)))
    expect(document.documentElement.dataset['theme']).toBe('light')
    await act(async () => root.unmount())
  })
})
