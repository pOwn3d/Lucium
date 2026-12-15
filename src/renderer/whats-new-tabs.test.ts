// @vitest-environment happy-dom
// The headings of the sheet of the news (a segmented selector since the redesign), in a document: a click and the arrows show the changes of a heading, with the focus on its segment.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { choose, dropDownIn, mount, type Mounted } from './dom.test-support'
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
  const tabs = () => [...root.querySelectorAll<HTMLElement>('[role="radio"]')]
  const shown = () => [...root.querySelectorAll('.news-points b')].map((one) => one.textContent)
  const press = (key: string) => act(() => void document.activeElement!.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true })))
  return { root, tabs, shown, press }
}

describe('the headings of the sheet of the news', () => {
  it('show the changes of the heading clicked, the region named by it, and the summary with the first one only', () => {
    const { root, tabs, shown } = open()
    expect(shown()).toEqual(['One'])
    expect(root.textContent).toContain('Summary')
    act(() => tabs()[1]!.click())
    expect(shown()).toEqual(['Two', 'Three'])
    expect(root.textContent).not.toContain('Summary')
    expect(root.querySelector('[role="region"]')!.getAttribute('aria-label')).toBe(tabs()[1]!.textContent)
    expect(tabs().map((tab) => tab.tabIndex)).toEqual([-1, 0, -1])
    expect(tabs().map((tab) => tab.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
  })

  it('follow the arrows, round the ends, with the focus on the segment shown', () => {
    const { tabs, shown, press } = open()
    act(() => tabs()[0]!.focus())
    press('ArrowRight')
    expect(shown()).toEqual(['Two', 'Three'])
    expect(document.activeElement).toBe(tabs()[1])
    press('ArrowLeft')
    press('ArrowLeft')
    expect(shown()).toEqual(['Four'])
    press('Home')
    expect(shown()).toEqual(['One'])
  })

  it('are a drop-down beyond five, which shows the changes of the heading it is set on', async () => {
    const many = ['added', 'changed', 'deprecated', 'removed', 'fixed', 'security'].map((kind, index) => ({ kind: kind as 'added', name: kind, points: [{ title: `Point ${index}`, text: '' }] }))
    mounted = mount(createElement(WhatsNewView, { sheet: { ...sheet, sections: many }, onClose: noop, onNever: noop }))
    const headings = dropDownIn(mounted.container, 'Rubriques')
    expect(document.getElementById(headings.getAttribute('aria-controls')!)!.querySelectorAll('[role="option"]')).toHaveLength(6)
    await choose(mounted.container, 'Rubriques', 3)
    expect([...mounted.container.querySelectorAll('.news-points b')].map((one) => one.textContent)).toEqual(['Point 3'])
  })
})
