// @vitest-environment happy-dom
// The card of a tab under a resting pointer (HoverCard.tsx, `useHoverCard`), mounted in a document: its timers, the listeners it puts on the
// window and what it leaves behind when the sidebar goes. A static render shows none of this: effects do not run in it.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOVER_DELAY_MS, HoverCard, useHoverCard } from './HoverCard'
import type { TabItem } from '@shared/model'
import { defaultSettings } from '@shared/model-defaults'
import { featureRuns } from '@shared/features'
import { installBridge, mount, type Mounted } from './dom.test-support'
import { CARD_OFFSET, CARD_ROW_GAP } from '@shared/hover-card'
import sidebarCss from './sidebar.css?raw'

type Card = ReturnType<typeof useHoverCard>

let card: Card
let mounted: Mounted | null = null

/** A sidebar reduced to the hook: it says which tab the card is for, and where. */
function Probe() {
  card = useHoverCard()
  return createElement('output', null, card.anchor ? `${card.anchor.tabId}@${card.anchor.x}` : 'none')
}

const shown = (): string => mounted!.container.textContent ?? ''
const row = (): HTMLElement => {
  const element = document.createElement('div')
  element.getBoundingClientRect = () => ({ top: 40, bottom: 68 }) as DOMRect
  return element
}
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
const fire = (event: Event, target: EventTarget = window): void => act(() => void target.dispatchEvent(event))

beforeEach(() => {
  vi.useFakeTimers({ now: 100_000 })
  mounted = mount(createElement(Probe))
})

afterEach(() => {
  mounted?.unmount()
  mounted = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the card of a tab', () => {
  it('appears once the pointer has rested a second and a half on the row, not before, and where the pointer is by then', () => {
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS - 1)
    expect(shown()).toBe('none')
    fire(new MouseEvent('mousemove', { clientX: 85 }))
    wait(1)
    expect(shown()).toBe('t1@85')
  })

  it('never appears for a pointer that left before the delay', () => {
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS - 1)
    act(() => card.leave())
    wait(HOVER_DELAY_MS)
    expect(shown()).toBe('none')
  })

  it('goes as soon as the user does something elsewhere: a click, a key, the wheel, a scroll, a drag, a menu, another window', () => {
    for (const event of [new MouseEvent('mousedown'), new KeyboardEvent('keydown'), new Event('wheel'), new Event('scroll'), new Event('dragstart'), new MouseEvent('contextmenu'), new Event('blur')]) {
      act(() => card.start('t1', row(), 30))
      wait(HOVER_DELAY_MS)
      expect(shown(), event.type).toBe('t1@30')
      fire(event)
      expect(shown(), event.type).toBe('none')
      // Past the moment the next card would still come at once.
      wait(1000)
    }
  })

  it('stays when the click or the wheel is on the card itself', () => {
    const inside = document.createElement('button')
    const cardElement = document.createElement('div')
    cardElement.className = 'hover-card'
    cardElement.append(inside)
    document.body.append(cardElement)
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS)
    fire(new MouseEvent('mousedown', { bubbles: true }), inside)
    fire(new Event('wheel', { bubbles: true }), inside)
    expect(shown()).toBe('t1@30')
    cardElement.remove()
  })

  it('comes almost at once for the next tab when a card has just gone, and waits the whole delay again later', () => {
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS)
    act(() => card.hide())
    act(() => card.start('t2', row(), 30))
    wait(120)
    expect(shown()).toBe('t2@30')

    act(() => card.hide())
    wait(451)
    act(() => card.start('t3', row(), 30))
    wait(120)
    expect(shown()).toBe('none')
    wait(HOVER_DELAY_MS - 120)
    expect(shown()).toBe('t3@30')
  })

  it('stays a moment after the pointer left the row, and for good once the pointer is on it', () => {
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS)
    act(() => card.leave())
    wait(219)
    expect(shown()).toBe('t1@30')
    wait(1)
    expect(shown()).toBe('none')

    wait(1000)
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS)
    act(() => card.leave())
    wait(100)
    act(() => card.keep())
    wait(5000)
    expect(shown()).toBe('t1@30')
  })
})

// The card must not close, move or change under a pointer on its way to it.
describe('a card the pointer is going to', () => {
  const open = (): void => {
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS)
  }

  it('is not replaced by the card of a row crossed on the way', () => {
    open()
    act(() => card.leave())
    act(() => card.start('t2', row(), 40))
    wait(50)
    act(() => card.keep())
    wait(5000)
    expect(shown()).toBe('t1@30')
  })

  it('stays, where it is, when the pointer comes back on its row', () => {
    open()
    act(() => card.leave())
    wait(100)
    act(() => card.start('t1', row(), 90))
    wait(5000)
    expect(shown()).toBe('t1@30')
  })

  it('forgets a row the pointer only crossed before going elsewhere', () => {
    open()
    act(() => card.leave())
    act(() => card.start('t2', row(), 40))
    wait(50)
    act(() => card.leave())
    wait(120)
    expect(shown()).toBe('t1@30')
    wait(100)
    expect(shown()).toBe('none')
  })

  it('does not close at once when the pointer slips off it, and can be taken back', () => {
    open()
    act(() => card.keep())
    act(() => card.cardLeave())
    wait(219)
    expect(shown()).toBe('t1@30')
    act(() => card.keep())
    wait(5000)
    expect(shown()).toBe('t1@30')
    act(() => card.cardLeave())
    wait(220)
    expect(shown()).toBe('none')
  })

  it('stays under the pointer when the row loses the focus to one of its buttons', () => {
    const button = document.createElement('button')
    const element = document.createElement('div')
    element.className = 'hover-card'
    element.append(button)
    const tabRow = document.createElement('div')
    document.body.append(element, tabRow)
    open()
    act(() => card.keep())
    fire(new FocusEvent('blur', { relatedTarget: button }), tabRow)
    act(() => card.leave())
    wait(5000)
    expect(shown()).toBe('t1@30')
    element.remove()
    tabRow.remove()
  })

  it('has a bridge over the gap to its row and over the room left of it', () => {
    expect(sidebarCss).toMatch(/\.sidebar \.hover-card\.actionable::before \{[^}]*position: absolute;[^}]*z-index: -1;[^}]*\}/)
    const [, top, bottom, left] = /\.hover-card\.actionable::before \{[^}]*top: -(\d+)px; right: 0; bottom: -(\d+)px; left: -(\d+)px/.exec(sidebarCss) ?? []
    expect(Number(top)).toBeGreaterThan(CARD_ROW_GAP)
    expect(Number(bottom)).toBeGreaterThan(CARD_ROW_GAP)
    expect(Number(left)).toBeGreaterThan(CARD_OFFSET)
  })
})

describe('the settings of the card', () => {
  const hoverFor = (): void => {
    act(() => card.start('t1', row(), 30))
    wait(HOVER_DELAY_MS * 2)
  }
  const Off = () => {
    card = useHoverCard(false)
    return createElement('output', null, card.anchor ? 'card' : 'none')
  }

  it('shows no card at all when the card is turned off', () => {
    mounted!.unmount()
    mounted = mount(createElement(Off))
    hoverFor()
    expect(shown()).toBe('none')
  })

  it('asks for the picture of the page only when the card is to have one', () => {
    const asked: string[] = []
    installBridge({ tabThumbnail: (id: string) => (asked.push(id), Promise.resolve('data:image/png;base64,AA==')) })
    const tab = { id: 't1', title: 'A', url: 'https://a.example/' } as TabItem
    const draw = (image: boolean) => createElement(HoverCard, { tab, anchor: { tabId: 't1', top: 0, bottom: 20, x: 5 }, runtime: undefined, sidebarWidth: 280, preview: true, image, resources: false })
    const without = mount(draw(false))
    expect(asked).toEqual([])
    without.unmount()
    const withIt = mount(draw(true))
    expect(asked).toEqual(['t1'])
    withIt.unmount()
  })

  it('has both on unless the person says otherwise, and takes no picture for a card that has none', () => {
    const settings = defaultSettings()
    expect([settings.tabCard, settings.tabCardImage]).toEqual([true, true])
    const runs = (patched: typeof settings) => featureRuns(patched, 'hover-cards')
    const only = { ...settings, tabGrid: false }
    expect(runs(only)).toBe(true)
    expect(runs({ ...only, tabCard: false })).toBe(false)
    expect(runs({ ...only, tabCardImage: false })).toBe(false)
    expect(runs({ ...only, tabCardImage: false, tabGrid: true })).toBe(true)
  })
})

describe('a sidebar that goes away', () => {
  it('takes back every listener it put on the window', () => {
    mounted!.unmount()
    const added: [string, unknown, unknown][] = []
    const removed: [string, unknown, unknown][] = []
    vi.spyOn(window, 'addEventListener').mockImplementation((...args: unknown[]) => void added.push(args as [string, unknown, unknown]))
    vi.spyOn(window, 'removeEventListener').mockImplementation((...args: unknown[]) => void removed.push(args as [string, unknown, unknown]))
    mounted = mount(createElement(Probe))
    expect(added.map(([name]) => name).sort()).toEqual(['blur', 'contextmenu', 'dragstart', 'keydown', 'mousedown', 'mousemove', 'scroll', 'wheel'])
    mounted.unmount()
    mounted = null
    // The same function, the same phase: anything else leaves the listener in place.
    expect(removed).toEqual(added)
  })

  it('leaves no card to come: the timer of a pointer that was resting is cancelled', () => {
    act(() => card.start('t1', row(), 30))
    expect(vi.getTimerCount()).toBe(1)
    mounted!.unmount()
    mounted = null
    expect(vi.getTimerCount()).toBe(0)
  })
})
