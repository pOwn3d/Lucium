// @vitest-environment happy-dom
// The quick access beside the ring: one press runs « Libérer maintenant » at the Medium strength, in the panel it opens so that the result and
// « Annuler » are on screen. Mounted in a document: the run waits for the first figures, and a press during a run starts nothing.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import type { LuciumApi } from '@shared/ipc'
import { memoryGauge, type ReleasePreview, type ResourceAction, type ResourceActionReply, type ResourceReport } from '@shared/resources'
import { FooterResources } from './ResourcePanel'
import { resetReleaseMemory } from './resource-release-memory'
import { click, mount, settle, type Mounted } from './dom.test-support'

const OTHERS = { count: 4, memoryMb: 1100, cpu: 2, gpuMemoryMb: 900, gpuCpu: 1 }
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
    resourceAction: (action) => {
      asked.push(action)
      return new Promise<ResourceActionReply>((resolve) => (answer = resolve))
    }
  }
  mounted = mount(createElement(FooterResources, { enabled: true, gauge: memoryGauge(8192, 16 * 1024, 1), shown: true, forceReduceMotion: true }))
  return mounted.container
}

const quick = (container: Element): HTMLButtonElement => container.querySelector<HTMLButtonElement>('.rg-quick')!
const ring = (container: Element): HTMLButtonElement => container.querySelector<HTMLButtonElement>('.rg-gauge')!
const said = (container: Element): string => container.querySelector('.rp-notice')?.textContent ?? ''
const released: ResourceActionReply = { released: { level: 'medium', slept: 3, refused: { unsent: 0, confirm: 0, other: 0, slow: 0 } } }

beforeEach(() => {
  setLanguage('fr')
  resetReleaseMemory()
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the quick access beside the ring', () => {
  it('says what it does, in both languages', () => {
    expect(quick(footer()).getAttribute('aria-label')).toBe('Libérer maintenant au niveau Moyen (recommandé)')
    mounted!.unmount()
    setLanguage('en')
    expect(quick(footer()).getAttribute('aria-label')).toBe('Free up now at the Medium level (recommended)')
  })

  it('opens the panel and asks for the Medium strength only, once the first figures are there', async () => {
    const container = footer()
    await click(quick(container))
    expect(container.querySelector('.rp-panel')).not.toBeNull()
    expect(asked).toEqual([])
    push(report())
    expect(asked).toEqual([{ kind: 'sleep-level', level: 'medium' }])
    expect(said(container)).toBe(t('resources.liberer-en-cours.other', { count: 3 }))
    await settle(() => answer(released))
    push(report())
    expect(asked).toHaveLength(1)
  })

  it('starts nothing while a run goes, and says one is already going on until it ends', async () => {
    const container = footer()
    await click(quick(container))
    push(report())
    await click(quick(container))
    expect(asked).toHaveLength(1)
    expect(said(container)).toBe(t('resources.liberer-deja-en-cours'))
    await settle(() => answer(released))
    expect(said(container)).toBe('3 onglets mis en veille')
  })

  it('says the same from a panel opened again while the run goes, before any figure', async () => {
    const container = footer()
    await click(quick(container))
    push(report())
    await click(ring(container))
    expect(container.querySelector('.rp-panel')).toBeNull()
    await click(quick(container))
    expect(asked).toHaveLength(1)
    expect(said(container)).toBe(t('resources.liberer-deja-en-cours'))
  })

  it('says there is nothing to put to sleep when Medium would take no tab', async () => {
    const container = footer()
    await click(quick(container))
    push(report(0))
    expect(asked).toEqual([])
    expect(said(container)).toBe(t('resources.rien-a-endormir'))
  })

  it('forgets a press whose panel was closed before the figures came', async () => {
    const container = footer()
    await click(quick(container))
    await click(ring(container))
    await click(ring(container))
    push(report())
    expect(asked).toEqual([])
  })

  it('leaves the ring as it was: it opens the panel and releases nothing', async () => {
    const container = footer()
    await click(ring(container))
    push(report())
    expect(container.querySelector('.rp-panel')).not.toBeNull()
    expect(asked).toEqual([])
  })
})
