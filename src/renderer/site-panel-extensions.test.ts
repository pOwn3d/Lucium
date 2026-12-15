// @vitest-environment happy-dom
// The panel of the site (the shield button) has no row of extensions any more: they are in the popover of the puzzle button (designer answer 8, card 1790).

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExtensionInfo, UiSnapshot } from '@shared/ipc'
import { createInitialState, reduce } from '@shared/sidebar'
import panelCss from './site-panel.css?raw'
import { SitePanel } from './SitePanel'
import { installBridge, mount, settle, type Mounted } from './dom.test-support'

const DEV: ExtensionInfo = { id: 'a'.repeat(32), name: 'Dev', version: '1.0', profileId: 'default', source: 'unpacked', enabled: true }

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.restoreAllMocks()
})

describe('the panel of the site', () => {
  it('draws no section, no row and no tile of extensions, even with one installed in the profile of the tab', async () => {
    const ctx = { now: 1, newId: ((n = 0) => () => `id${++n}`)() }
    let state = createInitialState(ctx)
    state = reduce(state, { type: 'tab/open', url: 'https://exemple.fr/a', spaceId: state.spaces[0]!.id }, ctx)
    installBridge({ getSnapshot: async () => ({ state, extensions: [DEV], runtime: { tabs: {} }, private: false }) as unknown as UiSnapshot, dispatch: async () => undefined })
    mounted = mount(createElement(SitePanel))
    await settle()
    const root = mounted.container
    expect(root.querySelector('.scc')).not.toBeNull()
    expect(root.querySelector('.scc-extensions')).toBeNull()
    expect(root.querySelector('[data-extension]')).toBeNull()
    expect(root.querySelector('.scc-ext-page')).toBeNull()
  })

  it('has no stylesheet rule for the row of the extensions', () => {
    expect(panelCss).not.toContain('.scc-ext')
  })
})
