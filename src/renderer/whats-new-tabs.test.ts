// @vitest-environment happy-dom
// The tabs of the sheet of the news, in a document: a click and the arrows show the changes of a heading, with the focus on its tab.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, type Mounted } from './dom.test-support'
import { WhatsNewView } from './WhatsNewSheet'

vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => null }))

const section = (kind: 'added' | 'fixed' | 'security', ...titles: string[]) => ({ kind, name: kind, points: titles.map((title) => ({ title, text: '' })) })
const sheet = { version: '1.0.0', date: '', intro: 'Summary', fromUpdate: false, sections: [section('added', 'One'), section('fixed', 'Two', 'Three'), section('security', 'Four')] }
const noop = () => undefined

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

function open() {
  mounted = mount(createElement(WhatsNewView, { sheet, onClose: noop, onNever: noop }))
  const root = mounted.container
  const tabs = () => [...root.querySelectorAll<HTMLElement>('[role="tab"]')]
  const shown = () => [...root.querySelectorAll('.news-points b')].map((one) => one.textContent)
  const press = (key: string) => act(() => void document.activeElement!.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true })))
  return { root, tabs, shown, press }
}

describe('the tabs of the sheet of the news', () => {
  it('show the changes of the heading clicked, its panel named by its tab, and the summary with the first one only', () => {
    const { root, tabs, shown } = open()
    expect(shown()).toEqual(['One'])
    expect(root.textContent).toContain('Summary')
    act(() => tabs()[1]!.click())
    expect(shown()).toEqual(['Two', 'Three'])
    expect(root.textContent).not.toContain('Summary')
    expect(root.querySelector('[role="tabpanel"]')!.getAttribute('aria-labelledby')).toBe(tabs()[1]!.id)
    expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1])
  })

  it('follow the arrows, round the ends, with the focus on the tab shown', () => {
    const { tabs, shown, press } = open()
    act(() => tabs()[0]!.focus())
    press('ArrowDown')
    expect(shown()).toEqual(['Two', 'Three'])
    expect(document.activeElement).toBe(tabs()[1])
    press('ArrowUp')
    press('ArrowUp')
    expect(shown()).toEqual(['Four'])
    press('Home')
    expect(shown()).toEqual(['One'])
  })
})
