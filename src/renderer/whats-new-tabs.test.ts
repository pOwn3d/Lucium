// @vitest-environment happy-dom
// The headings of the sheet of the news, in a document: every one of them on opening, then the one chosen in the filter of the header.

import { createElement } from 'react'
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
  const shown = () => [...root.querySelectorAll('.news-points b')].map((one) => one.textContent)
  const headings = () => [...root.querySelectorAll('.news-heading')].map((one) => one.textContent)
  return { root, shown, headings }
}

describe('the headings of the sheet of the news', () => {
  it('are all shown on opening, each with its title in the text, under the summary', () => {
    const { root, shown, headings } = open()
    expect(shown()).toEqual(['One', 'Two', 'Three', 'Four'])
    expect(headings()).toHaveLength(3)
    expect(root.textContent).toContain('Summary')
  })

  it('are chosen one at a time in the filter of the header, which shows its changes alone and no summary', async () => {
    const { root, shown, headings } = open()
    const filter = dropDownIn(root, 'Rubriques')
    expect(filter.closest('.lu-sheet-tools')).not.toBeNull()
    expect(document.getElementById(filter.getAttribute('aria-controls')!)!.querySelectorAll('[role="option"]')).toHaveLength(4)
    await choose(root, 'Rubriques', 1)
    expect(shown()).toEqual(['Two', 'Three'])
    expect(headings()).toHaveLength(1)
    expect(root.textContent).not.toContain('Summary')
    await choose(root, 'Rubriques', -1)
    expect(shown()).toHaveLength(4)
  })
})
