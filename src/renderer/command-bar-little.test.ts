// @vitest-environment happy-dom
// The list of the mini window's bar (design of the refonte, T10): « Suggestions » keeps its title before anything is typed, with a line that says why it is empty.

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import { createInitialState } from '@shared/sidebar'
import sheet from './command-bar.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({}), useSnapshot: () => holder.snapshot }))

const { CommandBar } = await import('./CommandBar')

function draw(initial: string, tabs: number): void {
  const base = createInitialState({ now: 1, newId: () => 'id' })
  const open = Array.from({ length: tabs }, (_, i) => ({ id: `t${i}`, spaceId: base.activeSpaceId, url: `https://exemple.org/${i}`, title: `Page ${i}`, pinned: false, createdAt: 1, lastActiveAt: 2 }))
  holder.snapshot = { state: { ...base, tabs: open }, runtime: { tabs: {} }, extensions: [], downloads: [], windows: [] } as unknown as UiSnapshot
  document.body.innerHTML = renderToStaticMarkup(createElement(CommandBar, { mode: 'little', initial, little: { id: 'l1' } }))
}
const emptyLine = (): string | undefined => document.querySelector('.cb-little-empty')?.textContent ?? undefined

beforeEach(() => {
  Object.assign(window, { lucium: {}, matchMedia: () => ({ matches: false }) })
  setLanguage('fr')
})
afterEach(() => {
  document.body.innerHTML = ''
})

describe('the suggestions of the mini window before anything is typed', () => {
  it('are named by their title and one line, after the open tabs or alone', () => {
    for (const tabs of [2, 0]) {
      draw('', tabs)
      expect(emptyLine(), `${tabs} tabs`).toBe('Tapez pour voir des suggestions.')
      expect([...document.querySelectorAll('.group-title')].at(-1)!.textContent).toBe('Suggestions')
    }
  })

  it('say nothing of it once something is typed', () => {
    draw('page', 1)
    expect(emptyLine()).toBeUndefined()
  })
})

describe('the rows of the mini window', () => {
  const rule = (selector: string): string => sheet.slice(sheet.indexOf(`${selector} {`), sheet.indexOf('}', sheet.indexOf(`${selector} {`)))

  it('are 40 px, the chosen one on the soft accent, and it alone says what Enter does', () => {
    expect(rule('.palette.cb-little .results li')).toContain('height: 40px')
    expect(rule('.palette.cb-little .results li.selected')).toContain('background: var(--accent-doux)')
    expect(rule('.palette.cb-little .results li:not(.selected) .chip')).toContain('display: none')
  })

  it('writes the Enter key in the word of the chosen row, and has no frame round its field', () => {
    draw('', 2)
    expect(document.querySelectorAll('li.selected .chip .keycap')).toHaveLength(1)
    expect(document.querySelectorAll('li:not(.selected) .chip .keycap')).toHaveLength(0)
    expect(rule('.palette.cb-little .palette-input:focus-visible')).toContain('outline: 0')
  })
})
