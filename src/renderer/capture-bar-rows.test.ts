// @vitest-environment happy-dom
// What the capture script reads of the command bar (bar-rows.ts), run on the markup the real bar draws (src/renderer/CommandBar.tsx, rendered here from a
// real state), not on a copy of it: a bar whose list, group titles or chosen line change their markup fails here, and not in the middle of a capture.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import { readBarRows } from '../../scripts/site-captures/bar-rows'
import { COMMAND_GROUP } from '../../scripts/site-captures/labels'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))

const { CommandBar } = await import('./CommandBar')

/** The bar of the main window, opened on `initial`, over a window with one tab. */
function drawBar(initial: string, language: 'fr' | 'en'): void {
  setLanguage(language)
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const tab = { id: 't1', spaceId: base.activeSpaceId, url: 'https://exemple.org/page', title: 'Une page', pinned: false, createdAt: 1, lastActiveAt: 2 } as never
  holder.snapshot = { state: { ...base, tabs: [tab] }, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [] } as unknown as UiSnapshot
  document.body.innerHTML = renderToStaticMarkup(createElement(CommandBar, { mode: 'current', initial }))
}

beforeEach(() => {
  Object.assign(window, { lucium: {}, matchMedia: () => ({ matches: false }) })
})
afterEach(() => {
  document.body.innerHTML = ''
  setLanguage('fr')
})

describe('the lines of the command bar as the capture script reads them', () => {
  it('gives each line of the redrawn bar with the title of its group and the chosen one, in both languages', () => {
    drawBar('page', 'fr')
    const rows = readBarRows()
    expect(rows.map((row) => row.group)).toContain('Onglets ouverts')
    expect(rows.find((row) => row.group === 'Onglets ouverts')).toMatchObject({ label: 'Une page', selected: true })
    // The commands are listed under the title the scenes of features.ts look for.
    expect(rows.some((row) => row.group === COMMAND_GROUP.fr)).toBe(true)
    // One line is chosen, and it is the first.
    expect(rows.filter((row) => row.selected)).toHaveLength(1)
    expect(rows[0]!.selected).toBe(true)

    drawBar('page', 'en')
    expect(readBarRows().map((row) => row.group)).toContain('Open tabs')
    expect(readBarRows().some((row) => row.group === COMMAND_GROUP.en)).toBe(true)
  })

  it('names no group for a line that no title comes before, and reads nothing from a page without a list', () => {
    document.body.innerHTML = '<ul class="results"><li role="option" aria-selected="false"><span class="label">Seule</span></li></ul>'
    expect(readBarRows()).toEqual([{ label: 'Seule', group: '', selected: false }])
    document.body.innerHTML = '<p>Rien</p>'
    expect(readBarRows()).toEqual([])
  })

  it('stands alone: Playwright sends its source text to the page, which has none of the imports of this file', () => {
    const source = readBarRows.toString()
    expect(source).not.toMatch(/\b(?:import|require)\b/)
    // Run in a scope that has only the document, as the page does.
    const alone = new Function('document', `return (${source})()`)(document) as ReturnType<typeof readBarRows>
    expect(alone).toEqual(readBarRows())
  })
})
