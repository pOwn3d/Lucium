// @vitest-environment happy-dom
// The report of the import stays in view on a short window: the list of browsers gives up height before it, and a report that still lands out of view is
// scrolled to. On Linux the third line of a refusal was under the buttons (trials of 1.1.18).

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import sheet from './import-sheet.css?raw'

const holder = vi.hoisted(() => {
  const state = {
    sources: 1,
    api: {
      importSources: async () => Array.from({ length: state.sources }, (_, i) => ({ id: `s${i}`, name: `Navigateur ${i}`, blurb: '', categories: ['history'], profiles: [] })),
      importPreview: async () => ({ ok: false, message: 'refus', bookmarks: 0, folders: 0, history: 0, skipped: 0 })
    }
  }
  return state
})
vi.mock('./api', () => ({ api: () => holder.api }))

import { ImportSheet } from './ImportSheet'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('the report of the import', () => {
  it('is brought into view when it comes', async () => {
    setLanguage('fr')
    const scrolled: string[] = []
    const proto = HTMLElement.prototype
    const before = proto.scrollIntoView
    proto.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.textContent ?? '')
    }
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    try {
      await act(async () => root.render(createElement(ImportSheet)))
      await act(async () => host.querySelector<HTMLInputElement>('input[type="radio"]')!.click())
      expect(scrolled).toEqual([])
      await act(async () => host.querySelector<HTMLButtonElement>('.button.primary')!.click())
      expect(scrolled).toEqual(['refus'])
    } finally {
      await act(async () => root.unmount())
      proto.scrollIntoView = before
      host.remove()
    }
  })

  it('gives its floor to a list that has several browsers, and none to a list of one, which keeps its own height', async () => {
    const floored = [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*min-height[^{}]*)\}/g)].map((rule) => rule[1]!.trim()).filter((selector) => selector.includes('import-sources'))
    expect(floored).toEqual(['.card.import > .import-sources.several'])
    const found: boolean[] = []
    for (const count of [1, 2]) {
      holder.sources = count
      const host = document.body.appendChild(document.createElement('div'))
      const root = createRoot(host)
      await act(async () => root.render(createElement(ImportSheet)))
      found.push(host.querySelector('.import-sources')!.matches(floored[0]!))
      await act(async () => root.unmount())
      host.remove()
    }
    holder.sources = 1
    expect(found).toEqual([false, true])
  })

  it('is not what gives up height: the list of browsers is, and the report keeps clear of the buttons when scrolled to', () => {
    expect(sheet).toMatch(/\.card\.import \{[^}]*flex-direction: column/)
    expect(sheet).toMatch(/\.import > \* \{ flex: none; \}/)
    expect(sheet).toMatch(/\.import-report \{ scroll-margin-bottom: \d+px; \}/)
  })
})
