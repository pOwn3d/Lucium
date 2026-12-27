// @vitest-environment happy-dom
// The mode of a site in the site panel (« Mode de blocage pour ce site »): a drop-down named by its visible label, set on the mode the site follows, and a choice
// asks the state for that mode of that site ("general" is no choice of its own: it forgets the site's).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { defaultSettings } from '@shared/model'
import { click, mount, type Mounted } from './dom.test-support'

const dispatch = vi.fn()
let report: { page: { host: string; count: number }[]; site: { host: string; count: number }[] } = { page: [], site: [] }
let settings = defaultSettings()
vi.mock('./api', () => ({
  api: () => ({ dispatch, blockedCount: () => Promise.resolve(0), blockedHosts: () => Promise.resolve(report), openOverlay: () => undefined }),
  useSnapshot: () => ({ state: { settings, tabs: [] } })
}))

import { Shields } from './Shields'

let mounted: Mounted | null = null
const panel = (): HTMLElement => {
  mounted = mount(createElement(Shields, { url: 'https://www.exemple.fr/a', tabId: 't1' }))
  return mounted.container
}
const mode = (container: HTMLElement): HTMLButtonElement => container.querySelector<HTMLButtonElement>('[role="combobox"]')!
/** Chooses a row of the list as the pointer does: the button opens it, then the row is clicked. */
async function choose(container: HTMLElement, value: string): Promise<void> {
  await click(mode(container))
  await click(document.getElementById(mode(container).getAttribute('aria-controls')!)!.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)!)
}

beforeEach(() => {
  setLanguage('fr')
  settings = { ...defaultSettings(), blockMode: 'standard' }
  dispatch.mockClear()
  report = { page: [], site: [] }
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the mode of a site in the site panel', () => {
  it('is named by its visible label, offers the general mode, Standard and Strict, and starts on the general mode', () => {
    const container = panel()
    const label = container.querySelector(`#${mode(container).getAttribute('aria-labelledby')}`)
    expect(label?.textContent).toBe('Mode de blocage pour ce site')
    expect(mode(container).getAttribute('data-value')).toBe('general')
    const list = document.getElementById(mode(container).getAttribute('aria-controls')!)!
    expect([...list.querySelectorAll('[role="option"]')].map((row) => row.getAttribute('data-value'))).toEqual(['general', 'standard', 'strict'])
  })

  it('starts on the mode the site has of its own', () => {
    settings = { ...settings, blockModeSites: { 'exemple.fr': 'strict' } }
    expect(mode(panel()).getAttribute('data-value')).toBe('strict')
  })

  it('asks for the mode chosen for this site, and for none when the general mode is chosen', async () => {
    const container = panel()
    await choose(container, 'strict')
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'blocking/site-mode', site: 'exemple.fr', mode: 'strict', tabId: 't1' })
    settings = { ...settings, blockModeSites: { 'exemple.fr': 'strict' } }
    mounted!.rerender(createElement(Shields, { url: 'https://www.exemple.fr/a', tabId: 't1' }))
    await choose(container, 'general')
    expect(dispatch).toHaveBeenLastCalledWith({ type: 'blocking/site-mode', site: 'exemple.fr', mode: null, tabId: 't1' })
  })
})

describe('the report of the site in the site panel', () => {
  it('lists the hosts blocked on the site once the detail is opened, even when the page on screen blocked none', async () => {
    report = { page: [], site: [{ host: 'pisteur.exemple.net', count: 3 }] }
    const container = panel()
    await act(async () => {})
    await click(container.querySelector<HTMLButtonElement>('.shields-detail button')!)
    expect(container.querySelector('.shields-detail')?.textContent).toContain('pisteur.exemple.net')
  })
})
