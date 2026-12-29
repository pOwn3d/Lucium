// @vitest-environment happy-dom
// The dialog of a question of Lucium (⌘Q, « Tout effacer ») in a document: where the focus starts, what Return and Escape answer, what is sent.

import { act, createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AskSheetRequest } from '@shared/ask-sheet'
import { click, mount, type Mounted } from './dom.test-support'
import { AskSheet } from './AskSheet'

const answerAsk = vi.hoisted(() => vi.fn())
vi.mock('./api', () => ({ api: () => ({ answerAsk }), useSnapshot: () => null }))

const quit: AskSheetRequest = { id: 'ask-1', name: 'quit', tone: 'question', icon: 'window', title: 'Quitter Lucium ?', lines: ['Une ligne.'], bullets: false, buttons: ['Quitter', 'Annuler'], cancelId: 1, defaultId: 0, check: 'Ne plus demander' }
const erase: AskSheetRequest = { id: 'ask-2', name: 'clear-all', tone: 'destroy', icon: 'trash', title: 'Tout effacer ?', lines: ['Un.', 'Deux.'], bullets: true, buttons: ['Tout effacer', 'Annuler'], cancelId: 1, defaultId: 1 }

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
  answerAsk.mockClear()
})

function open(request: AskSheetRequest) {
  mounted = mount(createElement(AskSheet, { request }))
  const root = mounted.container
  const button = (action: string) => root.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`)!
  const press = (key: string, target: Element = document.activeElement!) => act(() => void target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
  return { root, button, press }
}

describe('the dialog of ⌘Q', () => {
  it('puts the focus on « Quitter », « Annuler » at its left', () => {
    const { root, button } = open(quit)
    expect(document.activeElement).toBe(button('confirm'))
    expect([...root.querySelectorAll('footer button')].map((one) => one.textContent)).toEqual(['Annuler', 'Quitter'])
    expect(button('confirm').className).toContain('primary')
  })

  it('sends the button with the box as it is ticked', async () => {
    const { root, button } = open(quit)
    await click(root.querySelector<HTMLInputElement>('input[type="checkbox"]')!)
    await click(button('confirm'))
    expect(answerAsk).toHaveBeenCalledWith('ask-1', 0, true)
  })

  it('cancels on Escape, and Return on the box answers the default button', () => {
    const { root, press } = open(quit)
    press('Escape')
    expect(answerAsk).toHaveBeenLastCalledWith('ask-1', 1, false)
    press('Enter', root.querySelector('input[type="checkbox"]')!)
    expect(answerAsk).toHaveBeenLastCalledWith('ask-1', 0, false)
  })
})

describe('the dialog of « Tout effacer »', () => {
  it('puts the focus on « Annuler », draws the destruction in red and the facts as bullets', () => {
    const { root, button } = open(erase)
    expect(document.activeElement).toBe(button('cancel'))
    expect(button('confirm').className).toContain('danger')
    expect(root.querySelector('.ask-tile.destroy')).not.toBeNull()
    expect([...root.querySelectorAll('li')].map((one) => one.textContent)).toEqual(['Un.', 'Deux.'])
  })
})

describe('a question whose default button cancels (⌘Q that would lose something)', () => {
  it('answers « Annuler » to Return on the box to tick, not the main button', () => {
    const { root, press } = open({ ...quit, tone: 'destroy', defaultId: 1 })
    press('Enter', root.querySelector('input[type="checkbox"]')!)
    expect(answerAsk).toHaveBeenLastCalledWith('ask-1', 1, false)
  })
})

describe('the dialog of the pages with input not sent', () => {
  it('draws « Revenir aux pages » at the right as the main button, with the focus, and two pages of one site as two lines', () => {
    const { root, button, press } = open({ id: 'ask-3', name: 'unsent', tone: 'question', icon: 'window', title: '2 pages ont des saisies non enregistrées', lines: ['journal.example', 'journal.example'], bullets: true, buttons: ['Quitter Lucium', 'Revenir aux pages'], cancelId: 1, defaultId: 1, safeLast: true })
    expect([...root.querySelectorAll('footer button')].map((one) => one.textContent)).toEqual(['Quitter Lucium', 'Revenir aux pages'])
    expect(button('cancel').className).toContain('primary')
    expect(button('confirm').className).not.toContain('primary')
    expect(document.activeElement).toBe(button('cancel'))
    expect(root.querySelectorAll('li')).toHaveLength(2)
    press('Escape')
    expect(answerAsk).toHaveBeenLastCalledWith('ask-3', 1, false)
  })
})

describe('the sheet of « Effacer les données de navigation »', () => {
  const scope = { scope: 'profile' as const, label: 'Profil', note: 'Profil « A » seulement.', pages: { hour: 3, today: 9, week: 40, all: 214 }, cookieSites: 12, cacheBytes: 2048, settingSites: 4 }
  const sheet: AskSheetRequest = { id: 'ask-3', name: 'clear-all', tone: 'destroy', icon: 'trash', title: 'Effacer les données de navigation ?', lines: [], bullets: false, buttons: ['Effacer', 'Annuler'], cancelId: 1, defaultId: 1, clear: { scopes: [scope] } }
  const boxes = (root: ParentNode) => [...root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]

  it('starts on « Annuler », with every box ticked and their quantities', () => {
    const { root, button } = open(sheet)
    expect(document.activeElement).toBe(button('cancel'))
    expect(boxes(root).map((box) => box.checked)).toEqual([true, true, true, true])
    expect(root.textContent).toContain('214')
    expect(root.textContent).toContain('12')
  })

  it('sends the choice with « Effacer »', async () => {
    const { button } = open(sheet)
    await click(button('confirm'))
    expect(answerAsk).toHaveBeenCalledWith('ask-3', 0, false, { scope: 'profile', period: 'all', history: true, siteData: true, cache: true, siteSettings: true })
  })

  it('sends what is left ticked, not everything', async () => {
    const { root, button } = open(sheet)
    await click(boxes(root)[0]!)
    await click(button('confirm'))
    expect(answerAsk).toHaveBeenCalledWith('ask-3', 0, false, { scope: 'profile', period: 'all', history: false, siteData: true, cache: true, siteSettings: true })
  })

  it('cannot erase nothing', async () => {
    const { root, button } = open(sheet)
    for (const box of boxes(root)) await click(box)
    expect(button('confirm').getAttribute('aria-disabled')).toBe('true')
    await click(button('confirm'))
    expect(answerAsk).not.toHaveBeenCalled()
  })

  it('does not offer the settings of the sites where the erasure leaves them, and does not ask for them', async () => {
    const { root, button } = open({ ...sheet, clear: { scopes: [{ ...scope, settingSites: null }] } })
    expect(boxes(root)).toHaveLength(3)
    await click(button('confirm'))
    expect(answerAsk).toHaveBeenCalledWith('ask-3', 0, false, { scope: 'profile', period: 'all', history: true, siteData: true, cache: true, siteSettings: false })
  })
})
