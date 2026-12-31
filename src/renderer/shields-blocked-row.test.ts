// @vitest-environment happy-dom
// « Sites bloqués › » under the switch of the blocker: the number of hosts, and the list once asked for.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted } from './dom.test-support'
import { Shields } from './Shields'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, count: 12, report: { page: [] as unknown[], site: [] as unknown[] } }))
vi.mock('./api', () => ({ api: () => ({ blockedCount: async () => holder.count, blockedHosts: async () => holder.report, dispatch: async () => {} }), useSnapshot: () => holder.snapshot }))

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  holder.count = 12
})

async function open(report: typeof holder.report) {
  const state = createInitialState({ now: 0, newId: () => 'x' })
  holder.snapshot = { state: { ...state, settings: { ...state.settings, blockTrackers: true } } }
  holder.report = report
  mounted = mount(createElement(Shields, { url: 'https://exemple.fr/', tabId: 't' }))
  await act(async () => {})
  return { root: mounted.container, row: mounted.container.querySelector<HTMLButtonElement>('.shields-blocked')! }
}

const hosts = (...names: string[]) => names.map((host) => ({ host, count: 1 }))

describe('the row of the blocked sites', () => {
  it('counts the hosts of the page, and unfolds them on a click', async () => {
    const { root, row } = await open({ page: hosts('a.example', 'b.example'), site: hosts('a.example', 'b.example', 'c.example') })
    expect(row.textContent).toBe('Sites bloqués2')
    expect(row.getAttribute('aria-expanded')).toBe('false')
    expect(root.textContent).not.toContain('a.example')
    await click(row)
    expect(row.getAttribute('aria-expanded')).toBe('true')
    expect(root.textContent).toContain('a.example')
  })

  it('counts those of the site while the page has none', async () => {
    const { row } = await open({ page: [], site: hosts('c.example') })
    expect(row.textContent).toBe('Sites bloqués1')
  })

  it('stays when requests were blocked and no site is known for them', async () => {
    const { row } = await open({ page: [], site: [] })
    expect(row?.textContent).toBe('Sites bloqués0')
  })

  it('is not drawn when nothing was blocked', async () => {
    holder.count = 0
    const { root, row } = await open({ page: [], site: [] })
    expect(root.querySelector('.shields-row')).not.toBeNull()
    expect(row).toBeNull()
  })
})
