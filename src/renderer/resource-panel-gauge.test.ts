// @vitest-environment happy-dom
// The foot of the sidebar holds one button for the resources: the ring. The moon button beside it (a quick « Libérer maintenant » at Medium) was a
// duplicate of the ring and was removed; the Medium strength stays one press away in the panel the ring opens.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { LuciumApi } from '@shared/ipc'
import { memoryGauge, type ReleasePreview, type ResourceAction, type ResourceActionReply, type ResourceReport } from '@shared/resources'
import { FooterResources } from './ResourcePanel'
import { resetReleaseMemory } from './resource-release-memory'
import { click, mount, settle, type Mounted } from './dom.test-support'

const OTHERS = { count: 4, memoryMb: 1100, cpu: 2, gpuMemoryMb: 900, gpuCpu: 1, tabCount: 0, tabMemoryMb: 0 }
const VIEW = { tabs: [], others: OTHERS }
const report = (medium = 3): ResourceReport => ({
  memoryMb: 2000,
  cpu: 10,
  gauge: memoryGauge(2048, 16 * 1024, 1),
  ...VIEW,
  byCpu: VIEW,
  more: VIEW,
  byCpuMore: VIEW,
  levels: (['low', 'medium', 'high'] as const).map((level): ReleasePreview => ({ level, count: level === 'medium' ? medium : 5, memoryMb: 900, cpu: 2, siteTabs: 0 }))
})

let mounted: Mounted | null = null
let asked: ResourceAction[] = []
let answer: (reply: ResourceActionReply) => void = () => undefined
let push: (next: ResourceReport) => void = () => undefined

function footer(): HTMLElement {
  asked = []
  ;(window as unknown as { lucium: Partial<LuciumApi> }).lucium = {
    onResources: (listener) => {
      push = (next) => act(() => listener(next))
      return () => undefined
    },
    resourcePanel: () => undefined,
    onSnapshot: () => () => undefined,
    getSnapshot: () => new Promise(() => undefined),
    resourceAction: (action) => {
      asked.push(action)
      return new Promise<ResourceActionReply>((resolve) => (answer = resolve))
    }
  }
  mounted = mount(createElement(FooterResources, { enabled: true, gauge: memoryGauge(8192, 16 * 1024, 1), shown: true, forceReduceMotion: true }))
  return mounted.container
}

const ring = (container: Element): HTMLButtonElement => container.querySelector<HTMLButtonElement>('.rg-gauge')!

beforeEach(() => {
  setLanguage('fr')
  resetReleaseMemory()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the resources button of the sidebar foot', () => {
  it('is the ring alone: no second button beside it', () => {
    const container = footer()
    expect(container.querySelectorAll('button')).toHaveLength(1)
    expect(container.querySelector('.rg-quick')).toBeNull()
  })

  it('opens the panel and releases nothing', async () => {
    const container = footer()
    await click(ring(container))
    push(report())
    expect(container.querySelector('.rp-panel')).not.toBeNull()
    expect(asked).toEqual([])
  })

  it('offers the Medium strength in the panel, and a press on it asks for it', async () => {
    const container = footer()
    await click(ring(container))
    push(report())
    const medium = [...container.querySelectorAll<HTMLButtonElement>('.rp-level')].find((b) => b.textContent?.includes('3'))
    expect(medium).toBeDefined()
    await click(medium!)
    expect(asked).toEqual([{ kind: 'sleep-level', level: 'medium' }])
    await settle(() => answer({ released: { level: 'medium', slept: 3, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 } } }))
  })

  it('opens the task manager from the panel, which closes', async () => {
    const container = footer()
    await click(ring(container))
    push(report())
    await click(container.querySelector<HTMLButtonElement>('[data-action="resources-task-manager"]')!)
    expect(asked).toEqual([{ kind: 'task-manager' }])
    expect(container.querySelector('.rp-panel')).toBeNull()
  })

  it('puts the tabs of the rows to sleep one after the other, and says how many stayed awake (board B11)', async () => {
    const container = footer()
    await click(ring(container))
    const tabs = ['a', 'b'].map((tabId) => ({ tabId, name: tabId, url: `https://${tabId}.example/`, memoryMb: 100, cpu: 1 }))
    push({ ...report(), tabs })
    const all = container.querySelector<HTMLButtonElement>('[data-action="resources-sleep-shown"]')!
    expect(all.textContent).toBe('Mettre en veille ces 2 onglets')
    await click(all)
    expect(asked).toEqual([{ kind: 'sleep', tabId: 'a' }])
    expect(all.getAttribute('aria-disabled')).toBe('true')
    await settle(() => answer({ done: true }))
    expect(asked).toEqual([{ kind: 'sleep', tabId: 'a' }, { kind: 'sleep', tabId: 'b' }])
    await settle(() => answer({ done: false }))
    expect(container.querySelector('.rp-notice')!.textContent).toBe('1 onglet mis en veille. 1 onglet est resté éveillé.')
    expect(all.getAttribute('aria-disabled')).toBeNull()
  })
})
