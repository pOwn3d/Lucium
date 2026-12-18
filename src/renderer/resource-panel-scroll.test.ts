// @vitest-environment happy-dom
// The panel of the resources must scroll (ResourcePanel.tsx): with the wheel and the trackpad, which a region that drags the window swallows,
// and with the keyboard, whose arrows move between the rows and must give the key back where there is no row further.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { memoryGauge, type ResourceReport, type ResourceTab } from '@shared/resources'
import { ResourcePanel } from './ResourcePanel'
import { installBridge, mount, type Mounted } from './dom.test-support'
import panelCss from './resource-panel.css?raw'

const tabs: ResourceTab[] = ['a', 'b', 'c'].map((tabId) => ({ tabId, name: tabId, url: `https://${tabId}.example/`, memoryMb: 100, cpu: 1 }))
const others = { count: 1, memoryMb: 10, cpu: 0, gpuMemoryMb: 0, gpuCpu: 0, tabCount: 0, tabMemoryMb: 0 }
const report: ResourceReport = {
  memoryMb: 310,
  cpu: 3,
  gauge: memoryGauge(8000, 16000, 1),
  tabs,
  others,
  byCpu: { tabs, others },
  more: { tabs, others },
  byCpuMore: { tabs, others },
  levels: [{ level: 'low', count: 1, memoryMb: 100, cpu: 1, siteTabs: 0 }]
}

let mounted: Mounted
const panel = (): HTMLElement => mounted.container.querySelector<HTMLElement>('.rp-panel')!
const row = (index: number): HTMLElement => panel().querySelector<HTMLElement>(`[data-row="${index}"] [data-col="0"]`)!

/** A key on what has the focus; answers whether the panel took it (false: the browser scrolls with it). */
function press(target: HTMLElement, key: string): boolean {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  act(() => {
    target.focus()
    target.dispatchEvent(event)
  })
  return event.defaultPrevented
}

beforeEach(() => {
  installBridge({
    onResources: (listener: (next: ResourceReport) => void) => {
      queueMicrotask(() => act(() => listener(report)))
      return () => undefined
    },
    resourcePanel: () => undefined
  })
  mounted = mount(createElement(ResourcePanel, { closing: false, onClose: () => undefined }))
})
afterEach(() => mounted.unmount())

describe('the scroll of the panel', () => {
  it('is not part of the region that drags the window, which would swallow the wheel and the trackpad', () => {
    expect(panelCss).toMatch(/\.sidebar \.rp-panel \{[^}]*-webkit-app-region: no-drag;/)
  })

  it('moves between the rows with the arrows, Home and End', () => {
    expect(press(panel(), 'ArrowDown')).toBe(true)
    expect(document.activeElement).toBe(row(0))
    expect(press(row(0), 'ArrowDown')).toBe(true)
    expect(document.activeElement).toBe(row(1))
    expect(press(row(1), 'End')).toBe(true)
    expect(document.activeElement).toBe(row(2))
  })

  it('leaves the key to scroll where there is no row further, so that what is above and below the rows is reached', () => {
    for (const [from, key] of [[2, 'ArrowDown'], [2, 'End'], [0, 'ArrowUp'], [0, 'Home']] as const) {
      expect(press(row(from), key), `${key} on row ${from}`).toBe(false)
    }
  })

  it('leaves the arrows of a button outside the rows to the scroll', () => {
    const below = panel().querySelector<HTMLElement>('[data-action="resources-task-manager"]')!
    for (const key of ['ArrowUp', 'ArrowDown', 'Home', 'End']) expect(press(below, key), key).toBe(false)
    expect(document.activeElement).toBe(below)
  })
})
