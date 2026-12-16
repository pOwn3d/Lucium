// @vitest-environment happy-dom
// The drawings of the planche A03 as they are mounted: the line of a call off screen, and the duration and commands of the mini window.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { SidebarState } from '@shared/model'
import { click, mount, type Mounted } from './dom.test-support'
import { CallElsewhere } from './CallDrawings'
import { CallBand } from './CallWindowBand'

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
