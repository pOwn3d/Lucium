// @vitest-environment happy-dom
// The card of a closed folder: when it comes (1.5 s for a pointer, none for the keyboard), what stops it, and what it draws and
// says (FolderHoverCard.tsx, mounted in a document).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FOLDER_HOVER_DELAY_MS, HOVER_DELAY_MS, useHoverCard } from './HoverCard'
import { FolderHoverCard } from './FolderHoverCard'
import type { FolderCardRow } from '@shared/folder-hover-card'
import { setLanguage } from '@shared/i18n'
import { installBridge, mount, type Mounted } from './dom.test-support'

type Card = ReturnType<typeof useHoverCard>
let card: Card
let mounted: Mounted | null = null

function Probe() {
  card = useHoverCard()
  return createElement('output', null, card.anchor ? `${card.anchor.tabId}:${card.anchor.folder ? 'folder' : 'tab'}` : 'none')
}
const shown = (): string => mounted!.container.textContent ?? ''
const row = (): HTMLElement => {
  const element = document.createElement('div')
  element.getBoundingClientRect = () => ({ top: 40, bottom: 68, left: 0, right: 280 }) as DOMRect
  return element
}
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('when the card of a closed folder comes', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 100_000 })
    mounted = mount(createElement(Probe))
  })

  it('waits for the pointer 1.5 s, and says it is the card of a folder', () => {
    act(() => card.start('f1', row(), { folder: true }))
    wait(1499)
    expect(shown()).toBe('none')
    wait(1)
    expect(shown()).toBe('f1:folder')
  })

  it('keeps that delay right after a card went (the warm window is for tabs), and leaves the card of a tab at 0.5 s', () => {
    act(() => card.start('t1', row()))
    wait(499)
    expect(shown()).toBe('none')
    wait(1)
    expect(shown()).toBe('t1:tab')
    act(() => card.hide())
    act(() => card.start('f1', row(), { folder: true }))
    wait(1499)
    expect(shown()).toBe('none')
    wait(1)
    expect(shown()).toBe('f1:folder')
  })

  it('is the delay written in the mockups, 1500 ms', () => {
    expect(FOLDER_HOVER_DELAY_MS).toBe(1500)
    expect(HOVER_DELAY_MS).toBe(500)
  })

  it('comes at once to the keyboard', () => {
    act(() => card.start('f1', row(), { folder: true, now: true }))
    wait(0)
    expect(shown()).toBe('f1:folder')
  })

  it('goes at a click, a key (Escape), or the start of a drag, and never comes for a pointer that left', () => {
    for (const event of [new MouseEvent('mousedown'), new KeyboardEvent('keydown', { key: 'Escape' }), new Event('dragstart')]) {
      act(() => card.start('f1', row(), { folder: true }))
      wait(FOLDER_HOVER_DELAY_MS)
      expect(shown(), event.type).toBe('f1:folder')
      act(() => void window.dispatchEvent(event))
      expect(shown(), event.type).toBe('none')
      wait(1000)
    }
    act(() => card.start('f1', row(), { folder: true }))
    wait(FOLDER_HOVER_DELAY_MS - 1)
    act(() => card.leave())
    wait(FOLDER_HOVER_DELAY_MS)
    expect(shown()).toBe('none')
  })

  it('gives the keyboard to the card with the down arrow, which a tab does not', () => {
    const focus = vi.fn()
    installBridge({ tabCard: vi.fn(), tabCardFocus: focus })
    const button = document.createElement('button')
    button.setAttribute('data-id', 'f1')
    document.body.append(button)
    act(() => card.start('f1', button, { folder: true, now: true }))
    wait(0)
    act(() => void button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })))
    expect(focus).toHaveBeenCalledTimes(1)
    act(() => card.hide())
    act(() => card.start('f1', button, { now: true }))
    wait(0)
    act(() => void button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })))
    expect(focus).toHaveBeenCalledTimes(1)
    button.remove()
  })
})

const rows: FolderCardRow[] = [
  { kind: 'tab', id: 'a', title: 'Le phare et la marée', host: 'lemonde.fr', url: 'https://lemonde.fr/p' },
  { kind: 'tab', id: 'b', title: 'Été au bord de l’eau', host: 'shom.fr', url: 'https://shom.fr/b' },
  { kind: 'folder', id: 'f2', name: 'Romans' },
  { kind: 'tab', id: 'r', title: 'Romans maritimes', host: 'babelio.com', url: 'https://babelio.com/r' }
]

function draw(list: FolderCardRow[], handlers: Partial<{ onPick: (id: string) => void; onEscape: () => void }> = {}) {
  setLanguage('fr')
  installBridge({})
  mounted = mount(createElement(FolderHoverCard, { name: 'Lectures', rows: list, onPick: handlers.onPick ?? vi.fn(), onEscape: handlers.onEscape ?? vi.fn(), onPointer: vi.fn() }))
  return mounted.container
}
const type = (input: HTMLInputElement, value: string): void => {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const titles = (container: HTMLElement): string[] => [...container.querySelectorAll('.folder-card-title')].map((element) => element.textContent ?? '')

describe('what the card of a folder draws', () => {
  it('lists every tab with its title and host, the sub-folder as a heading, and says how many', () => {
    const view = draw(rows)
    expect(titles(view)).toEqual(['Le phare et la marée', 'Été au bord de l’eau', 'Romans maritimes'])
    expect(view.querySelector('.folder-card-heading')?.textContent).toBe('Romans')
    expect(view.querySelector('.folder-card-count')?.textContent).toBe('3 onglets')
    expect(view.querySelectorAll('.folder-card-host')[1]?.textContent).toBe('shom.fr')
  })

  it('finds « Été » with « ete », and says « n sur total » while searching', () => {
    const view = draw(rows)
    type(view.querySelector('input')!, 'ete')
    expect(titles(view)).toEqual(['Été au bord de l’eau'])
    expect(view.querySelector('.folder-card-count')?.textContent).toBe('1 sur 3')
    expect(view.querySelector('mark')?.textContent).toBe('Été')
  })

  it('tells a search that finds nothing from a folder that holds nothing', () => {
    const view = draw(rows)
    type(view.querySelector('input')!, 'gardienne')
    expect(view.querySelector('.folder-card-message')?.textContent).toMatch(/Aucun onglet ne contient\s«\s*gardienne\s*»\./)
    expect(view.querySelector('.folder-card-foot')).toBeNull()
    mounted!.unmount()
    const empty = draw([])
    expect(empty.querySelector('.folder-card-message')?.textContent).toBe('Aucun onglet dans ce dossier.')
    expect(empty.querySelector('.folder-card-count')?.textContent).toBe('aucun onglet')
  })

  it('shows the tab that is clicked, and closes at Escape', () => {
    const onPick = vi.fn()
    const onEscape = vi.fn()
    const view = draw(rows, { onPick, onEscape })
    act(() => void (view.querySelectorAll<HTMLButtonElement>('.folder-card-row')[2]!).click())
    expect(onPick).toHaveBeenCalledWith('r')
    act(() => void view.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(onEscape).toHaveBeenCalledTimes(1)
  })

  it('goes down the tabs with the arrows, back up to the search, and sends a letter typed on a tab to the search', () => {
    const view = draw(rows)
    document.body.append(view)
    const input = view.querySelector('input')!
    const buttons = view.querySelectorAll<HTMLButtonElement>('.folder-card-row')
    const press = (key: string): void => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
    input.focus()
    press('ArrowDown')
    expect(document.activeElement).toBe(buttons[0])
    press('ArrowDown')
    expect(document.activeElement).toBe(buttons[1])
    press('ArrowUp')
    press('ArrowUp')
    expect(document.activeElement).toBe(input)
    press('ArrowDown')
    press('m')
    expect(document.activeElement).toBe(input)
  })
})
