// @vitest-environment happy-dom
// The card of a tab under a resting pointer (HoverCard.tsx, `useHoverCard`), mounted in a document: its timers, the listeners it puts on the
// window and what it leaves behind when the sidebar goes. A static render shows none of this: effects do not run in it.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOVER_DELAY_MS, HoverCard, SWITCH_DELAY_MS, useHoverCard } from './HoverCard'
import type { TabItem } from '@shared/model'
import { defaultSettings } from '@shared/model-defaults'
import { featureRuns } from '@shared/features'
import { installBridge, mount, type Mounted } from './dom.test-support'

type Card = ReturnType<typeof useHoverCard>

let card: Card
let mounted: Mounted | null = null

/** A sidebar reduced to the hook: it says which tab the card is for, and where. */
function Probe() {
  card = useHoverCard()
  return createElement('output', null, card.anchor ? `${card.anchor.tabId}@${card.anchor.right}` : 'none')
}

const shown = (): string => mounted!.container.textContent ?? ''
const row = (): HTMLElement => {
  const element = document.createElement('div')
  element.getBoundingClientRect = () => ({ top: 40, bottom: 68, left: 0, right: 280 }) as DOMRect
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
  it('appears once the pointer has rested on the row, not before, with the two sides of its sidebar', () => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS - 1)
    expect(shown()).toBe('none')
    wait(1)
    expect(shown()).toBe('t1@280')
  })

  it('never appears for a pointer that left before the delay', () => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS - 1)
    act(() => card.leave())
    wait(HOVER_DELAY_MS)
    expect(shown()).toBe('none')
  })

  it('goes as soon as the user does something elsewhere: a click, a key, the wheel, a scroll, a drag, a menu, another window', () => {
    for (const event of [new MouseEvent('mousedown'), new KeyboardEvent('keydown'), new Event('wheel'), new Event('scroll'), new Event('dragstart'), new MouseEvent('contextmenu'), new Event('blur')]) {
      act(() => card.start('t1', row()))
      wait(HOVER_DELAY_MS)
      expect(shown(), event.type).toBe('t1@280')
      fire(event)
      expect(shown(), event.type).toBe('none')
      // Past the moment the next card would still come at once.
      wait(1000)
    }
  })

  it('stays when the card holds it and the window loses the focus to it: the card is in a view of its own', () => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
    act(() => card.keep())
    fire(new Event('blur'))
    expect(shown()).toBe('t1@280')
  })

  it('gives the keyboard to the card on Tab from its row, and only from its row', () => {
    const asked: number[] = []
    installBridge({ tabCardFocus: () => void asked.push(1) })
    const tabRow = document.createElement('div')
    tabRow.setAttribute('data-id', 't1')
    const other = document.createElement('div')
    other.setAttribute('data-id', 't2')
    document.body.append(tabRow, other)
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    fire(tab, tabRow)
    expect([asked.length, tab.defaultPrevented, shown()]).toEqual([1, true, 't1@280'])
    fire(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }), other)
    expect([asked.length, shown()]).toEqual([1, 'none'])
    tabRow.remove()
    other.remove()
  })

  it('gives the focus back to a row without opening its card again', () => {
    const target = document.createElement('button')
    target.addEventListener('focus', () => card.start('t1', row()))
    document.body.append(target)
    act(() => card.refocus(target))
    wait(HOVER_DELAY_MS * 2)
    expect([document.activeElement === target, shown()]).toEqual([true, 'none'])
    target.remove()
  })

  it('takes the place of the one there only once the pointer has rested on the other row', () => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
    act(() => card.start('t2', row()))
    wait(SWITCH_DELAY_MS - 1)
    expect(shown()).toBe('t1@280')
    wait(1)
    expect(shown()).toBe('t2@280')
  })

  it('comes almost at once for the next tab when a card has just gone, and waits the whole delay again later', () => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
    act(() => card.hide())
    act(() => card.start('t2', row()))
    wait(120)
    expect(shown()).toBe('t2@280')

    act(() => card.hide())
    wait(451)
    act(() => card.start('t3', row()))
    wait(120)
    expect(shown()).toBe('none')
    wait(HOVER_DELAY_MS - 120)
    expect(shown()).toBe('t3@280')
  })

  it('stays a moment after the pointer left the row, and for good once the pointer is on it', () => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
    act(() => card.leave())
    wait(219)
    expect(shown()).toBe('t1@280')
    wait(1)
    expect(shown()).toBe('none')

    wait(1000)
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
    act(() => card.leave())
    wait(100)
    act(() => card.keep())
    wait(5000)
    expect(shown()).toBe('t1@280')
  })
})

// The card must not close, move or change under a pointer on its way to it.
describe('a card the pointer is going to', () => {
  const open = (): void => {
    act(() => card.start('t1', row()))
    wait(HOVER_DELAY_MS)
  }

  it('is not replaced by the card of a row crossed on the way', () => {
    open()
    act(() => card.leave())
    act(() => card.start('t2', row()))
    wait(50)
    act(() => card.keep())
    wait(5000)
    expect(shown()).toBe('t1@280')
  })

  it('stays, where it is, when the pointer comes back on its row', () => {
    open()
    act(() => card.leave())
    wait(100)
    act(() => card.start('t1', row()))
    wait(5000)
    expect(shown()).toBe('t1@280')
  })

  it('forgets a row the pointer only crossed before going elsewhere', () => {
    open()
    act(() => card.leave())
    act(() => card.start('t2', row()))
    wait(50)
    act(() => card.leave())
    wait(120)
    expect(shown()).toBe('t1@280')
    wait(100)
    expect(shown()).toBe('none')
  })

  it('does not close at once when the pointer slips off it, and can be taken back', () => {
    open()
    act(() => card.keep())
    act(() => card.cardLeave())
    wait(219)
    expect(shown()).toBe('t1@280')
    act(() => card.keep())
    wait(5000)
    expect(shown()).toBe('t1@280')
    act(() => card.cardLeave())
    wait(220)
    expect(shown()).toBe('none')
  })
})

describe('the settings of the card', () => {
  const hoverFor = (): void => {
    act(() => card.start('t1', row()))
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
    const draw = (image: boolean) => createElement(HoverCard, { tab, runtime: undefined, preview: true, image, resources: false })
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
    expect(added.map(([name]) => name).sort()).toEqual(['blur', 'contextmenu', 'dragstart', 'keydown', 'mousedown', 'scroll', 'wheel'])
    mounted.unmount()
    mounted = null
    // The same function, the same phase: anything else leaves the listener in place.
    expect(removed).toEqual(added)
  })

  it('leaves no card to come: the timer of a pointer that was resting is cancelled', () => {
    act(() => card.start('t1', row()))
    expect(vi.getTimerCount()).toBe(1)
    mounted!.unmount()
    mounted = null
    expect(vi.getTimerCount()).toBe(0)
  })
})
