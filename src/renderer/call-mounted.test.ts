// @vitest-environment happy-dom
// The drawings of the planche A03 as they are mounted: the line of a call off screen, and the duration and commands of the mini window.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { SidebarState } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'
import { CallElsewhere } from './CallDrawings'
import { CallBand } from './CallWindowBand'
import { Sidebar } from './Sidebar'
import { SidebarUiContext, type SidebarUi } from './SidebarRows'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({
  api: () => new Proxy({}, { get: (_, name) => (name.toString().startsWith('on') ? () => () => undefined : () => Promise.resolve(undefined)) }),
  useSnapshot: () => holder.snapshot
}))

const state = { tabs: [{ id: 'v', spaceId: 's', url: 'https://visio.exemple/salle' }], spaces: [{ id: 's', name: 'Travail' }] } as unknown as SidebarState
let mounted: Mounted | null = null
beforeEach(() => {
  vi.useFakeTimers({ now: 2_000_000 })
  setLanguage('fr')
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
})

describe('a call, mounted', () => {
  it('has its line in the sidebar, with the space, the site and the way back', async () => {
    const back = vi.fn()
    mounted = mount(createElement(CallElsewhere, { state, tabId: 'v', onReturn: back }))
    expect(mounted.container.textContent).toContain('Travail · visio.exemple')
    await click(mounted.container.querySelector('.call-return')!)
    expect(back).toHaveBeenCalledWith('v')
    mounted.unmount()
    mounted = mount(createElement(CallElsewhere, { state, tabId: undefined, onReturn: back }))
    expect(mounted.container.textContent).toBe('')
  })

  it('is drawn by the sidebar when the shell says a call is off screen', () => {
    let n = 0
    const ctx = { now: 1, newId: () => `id${++n}` }
    const full = reduce(createInitialState(ctx), { type: 'tab/open', url: 'https://visio.exemple/salle', background: false }, ctx)
    const space = full.spaces[0]!
    const snapshot = { state: full, runtime: { tabs: {}, canGoBack: false, canGoForward: false, callElsewhere: full.tabs.at(-1)!.id }, engine: {}, extensions: [], downloads: [], windows: [], find: null, peek: null, sidePanel: null, toast: null, platform: 'darwin', private: false } as unknown as UiSnapshot
    holder.snapshot = snapshot
    const noop = (): void => undefined
    const ui: SidebarUi = { selected: new Set(), dragging: new Set(), mark: null, developerHosts: [], containers: [], badges: false, clickRow: noop, menuRow: noop, dragStartRow: noop, dragStartFolder: noop, dragEnd: noop, clearSelection: noop, hoverStart: noop, hoverEnd: noop }
    mounted = mount(createElement(SidebarUiContext.Provider, { value: ui }, createElement(Sidebar, { snapshot, space })))
    expect(mounted.container.querySelector('.call-line')?.textContent).toContain('visio.exemple')
  })

  it('shows in the mini window how long it lasted and the gestures the site offers', async () => {
    const act = vi.fn()
    mounted = mount(createElement(CallBand, { state: { site: 'visio.exemple', warning: false, since: 2_000_000 - 1_471_000, commands: [{ kind: 'hangup' }] }, act }))
    expect(mounted.container.querySelector('.cw-duration')?.textContent).toBe('24:31')
    expect(mounted.container.querySelectorAll('.call-command')).toHaveLength(1)
    await click(mounted.container.querySelector('.call-command')!)
    expect(act).toHaveBeenCalledWith({ kind: 'control', control: 'hangup' })
    expect(mounted.container.querySelector('.call-command')?.getAttribute('aria-label')).toBe(t('call-window.raccrocher'))
  })
})
