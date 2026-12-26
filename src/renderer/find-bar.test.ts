// @vitest-environment happy-dom
// The find bar's buttons (Panels.tsx, `FindBar`): with the setting `findRegex` off the bar has none; with it on it has case, whole words, accents and the
// expression, off at first, and each press changes what the next search asks for and, when something is typed, searches again at once.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { createInitialState } from '@shared/sidebar'
import { click, mount, type Mounted, type } from './dom.test-support'
import sheet from './find-bar.css?raw'

const holder = vi.hoisted(() => ({ snapshot: null as unknown, finds: [] as Array<[string, unknown]> }))
vi.mock('./api', () => ({
  api: () => ({ find: (text: string, options: unknown) => void holder.finds.push([text, options]), closeOverlay: () => undefined }),
  useSnapshot: () => holder.snapshot
}))

import { FindBar } from './Panels'

let mounted: Mounted | null = null

function bar(findRegex: boolean, find: unknown = null) {
  const base = createInitialState({ now: 0, newId: () => 'x' })
  holder.snapshot = { platform: 'darwin', state: { ...base, settings: { ...base.settings, findRegex } }, find }
  mounted = mount(createElement(FindBar))
  return mounted.container
}

const toggle = (container: HTMLElement, key: string) => container.querySelector<HTMLButtonElement>(`[data-find-toggle="${key}"]`)

beforeEach(() => {
  setLanguage('fr')
  holder.finds.length = 0
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the buttons of the find bar', () => {
  it('are case and whole words with the setting off, and both reach the search', async () => {
    const container = bar(false)
    expect([...container.querySelectorAll<HTMLButtonElement>('[data-find-toggle]')].map((b) => b.dataset['findToggle'])).toEqual(['matchCase', 'wholeWord'])
    expect(toggle(container, 'wholeWord')!.textContent).toBe('Mot entier')
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'école')
    await click(toggle(container, 'matchCase')!)
    await click(toggle(container, 'wholeWord')!)
    expect(holder.finds.at(-1)).toEqual(['école', { matchCase: true, wholeWord: true }])
  })

  it('announces Return, ⌘G and their reverses under the field', () => {
    const container = bar(false)
    expect(container.querySelector('.fb-hint')!.textContent).toBe('↵ ⌘G suivant · ⇧↵ ⇧⌘G précédent · Échap fermer')
  })

  it('are four with the setting on, named, and not pressed', () => {
    const container = bar(true)
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('[data-find-toggle]')]
    expect(buttons.map((b) => b.dataset['findToggle'])).toEqual(['matchCase', 'wholeWord', 'accents', 'regex'])
    for (const b of buttons) {
      expect(b.getAttribute('aria-label'), b.dataset['findToggle']).toBeTruthy()
      expect(b.getAttribute('aria-pressed')).toBe('false')
    }
  })

  it('search again with the option when one is pressed after a text is typed, and without it when it is pressed again', async () => {
    const container = bar(true)
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'école')
    expect(holder.finds.at(-1)).toEqual(['école', {}])
    await click(toggle(container, 'wholeWord')!)
    expect(holder.finds.at(-1)).toEqual(['école', { wholeWord: true }])
    expect(toggle(container, 'wholeWord')!.getAttribute('aria-pressed')).toBe('true')
    await click(toggle(container, 'accents')!)
    await click(toggle(container, 'matchCase')!)
    expect(holder.finds.at(-1)).toEqual(['école', { matchCase: true, wholeWord: true, accents: true }])
    await click(toggle(container, 'wholeWord')!)
    expect(holder.finds.at(-1)).toEqual(['école', { matchCase: true, accents: true }])
  })

  it('send the pressed options with the text that is typed next', async () => {
    const container = bar(true)
    await click(toggle(container, 'regex')!)
    expect(holder.finds).toEqual([])
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'a+')
    expect(holder.finds.at(-1)).toEqual(['a+', { regex: true }])
  })
})

describe('the counter of the find bar (design handoff § 18.6)', () => {
  it('reads « 3 sur 12 » and keeps the field in its normal state', () => {
    const container = bar(false, { text: 'a', matches: 12, ordinal: 3 })
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'a')
    expect(container.querySelector('.fb-count')!.textContent).toBe('3 sur 12')
    expect(container.querySelector('.fb-field')!.classList.contains('none')).toBe(false)
    expect(container.querySelector('.fb-input')!.hasAttribute('aria-invalid')).toBe(false)
  })

  it('says « Aucun résultat » for a miss, takes the danger contour, and announces it in a region that stays in the page', () => {
    const container = bar(false, { text: 'zzz', matches: 0, ordinal: 0 })
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'zzz')
    expect(container.querySelector('.fb-count')!.textContent).toBe('Aucun résultat')
    expect(container.querySelector('.fb-field')!.classList.contains('none')).toBe(true)
    expect(container.querySelector('.fb-input')!.getAttribute('aria-invalid')).toBe('true')
    expect(container.querySelector('[role="status"]')!.textContent).toBe('Aucun résultat')
    // The drawn counter is hidden from screen readers: the region is the one that speaks, so the miss is said once.
    expect(container.querySelector('.fb-count')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('does not claim a miss while the search has not answered yet', () => {
    const container = bar(false, null)
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'abc')
    expect(container.querySelector('.fb-field')!.classList.contains('none')).toBe(false)
    expect(container.querySelector('[role="status"]')!.textContent).toBe('')
  })

  it('draws its arrows and its close button with the icons of the new family', () => {
    const container = bar(false, { text: 'a', matches: 2, ordinal: 1 })
    type(container.querySelector<HTMLInputElement>('.fb-input')!, 'a')
    for (const selector of ['.fb-prev', '.fb-next', '.fb-close']) expect(container.querySelector(`${selector} .lu-icon svg`), selector).not.toBeNull()
  })
})

describe('the find bubble (design of the refonte, T18)', () => {
  it('has buttons of 30 px in a bubble with the corner of the bubbles', () => {
    expect(sheet).toMatch(/\.fb-btn \{[^}]*width: 30px; height: 30px;/)
    expect(sheet).toMatch(/\.fb \{[^}]*border-radius: var\(--r-grand\);/)
  })
})
