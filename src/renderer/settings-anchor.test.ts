// What a link to a group of Réglages does once the category is drawn (settings-anchor.ts), with a group made of the few things it reads.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FLASH_MS, FOLD_BODY, inClosedFold, LANDING_ROOM, landOnGroup, PINNED_TOP, type LandingContent, type LandingGroup, type LandingTimers } from './settings-anchor'

/** A clock the test winds by hand. */
function clock() {
  const pending = new Map<number, () => void>()
  let next = 0
  const timers: LandingTimers = {
    set: (run) => (pending.set(++next, run), next),
    clear: (timer) => void pending.delete(timer as number)
  }
  return { timers, wind: () => [...pending.values()].forEach((run) => run()), count: () => pending.size }
}

/**
 * A scrolling content `view` px tall holding `page` px of cards, with `pinned` px stuck at its top. As a browser does, it never scrolls past its end,
 * and the room the landing adds moves that end.
 */
function scroller({ page = 4000, view = 700, pinned = 0, at = 0 } = {}) {
  const properties = new Map<string, string>()
  const room = (): number => parseInt(properties.get(LANDING_ROOM) ?? '0', 10)
  let top = at
  const content: LandingContent = {
    get scrollTop() {
      return top
    },
    set scrollTop(value) {
      top = Math.max(0, Math.min(value, page + room() - view))
    },
    get scrollHeight() {
      return page + room()
    },
    clientHeight: view,
    style: { setProperty: (name, value) => void properties.set(name, value), removeProperty: (name) => properties.delete(name) },
    querySelector: (selector) => (selector === PINNED_TOP && pinned > 0 ? { offsetHeight: pinned } : null)
  }
  return { content, room }
}

/** A group at `offsetTop`, that writes what is done to it in `log`. */
function group(offsetTop: number) {
  const classes = new Set<string>()
  const log: string[] = []
  const element: LandingGroup = {
    offsetTop,
    get offsetWidth() {
      log.push('reflow')
      return 100
    },
    classList: {
      add: (name) => (classes.add(name), void log.push(`add ${name}`)),
      remove: (name) => (classes.delete(name), void log.push(`remove ${name}`))
    }
  }
  return { element, classes, log }
}

describe('the landing of a link on a group of Réglages', () => {
  it('scrolls to the group, 20 px under the top of the category, and lights it', () => {
    const { content } = scroller({ at: 400 })
    const { element, classes } = group(620)
    landOnGroup(content, element, clock().timers)
    expect(content.scrollTop).toBe(600)
    expect(classes.has('pref-flash')).toBe(true)
  })

  // The figures of « Mon Lucium » opened on the icon, measured in a Chromium with no window: the live preview (152 px) is pinned at the top, and the
  // group starts 527 px before the end of a view of 708.
  it('puts a group just under what is pinned at the top, even near the end of the page', () => {
    const { content } = scroller({ page: 1857, view: 708, pinned: 152 })
    landOnGroup(content, group(1411).element, clock().timers)
    expect(1411 - content.scrollTop).toBe(156)
  })

  it('adds room at the end only when the page is too short, and takes it back at the next arrival', () => {
    const { content, room } = scroller({ page: 1857, view: 708, pinned: 152 })
    landOnGroup(content, group(1411).element, clock().timers)
    expect(room()).toBe(106)
    landOnGroup(content, group(500).element, clock().timers)
    expect(room()).toBe(0)
    landOnGroup(content, group(1411).element, clock().timers)
    landOnGroup(content, null, clock().timers)
    expect(room()).toBe(0)
  })

  it('adds no room to a page with nothing pinned: a group near the end stays where the page stops', () => {
    const { content, room } = scroller({ page: 1000, view: 700 })
    landOnGroup(content, group(900).element, clock().timers)
    expect(room()).toBe(0)
    expect(content.scrollTop).toBe(300)
  })

  // The room is only a number on the content: the stylesheet is what turns it into scroll.
  it('has the stylesheet add that room under the last card of the scrolling content', () => {
    const css = readFileSync(new URL('./settings.css', import.meta.url), 'utf8')
    const rule = /^\.settings-content \{([^}]*)\}/m.exec(css)?.[1] ?? ''
    expect(rule).toContain(`padding: 16px 20px calc(24px + var(${LANDING_ROOM}, 0px));`)
  })

  it('tells a group that waits in a closed « Plus de réglages » (the window opens the fold first), and only that one', () => {
    const asked: string[] = []
    const inside = (hidden: boolean | null) => ({ closest: (selector: string) => (asked.push(selector), hidden === null ? null : { hidden }) })
    expect(inClosedFold(inside(true))).toBe(true)
    expect(inClosedFold(inside(false))).toBe(false)
    expect(inClosedFold(inside(null))).toBe(false)
    expect(new Set(asked)).toEqual(new Set([FOLD_BODY]))
  })

  it('lights it for FLASH_MS only', () => {
    const { timers, wind, count } = clock()
    const { element, classes } = group(100)
    landOnGroup(scroller().content, element, timers)
    expect(count()).toBe(1)
    wind()
    expect(classes.has('pref-flash')).toBe(false)
    expect(FLASH_MS).toBeGreaterThan(1000)
  })

  it('lights it again at a second arrival: the class is taken off, the page reflowed, then put back', () => {
    const { element, log } = group(100)
    landOnGroup(scroller().content, element, clock().timers)
    landOnGroup(scroller().content, element, clock().timers)
    expect(log).toEqual(['remove pref-flash', 'reflow', 'add pref-flash', 'remove pref-flash', 'reflow', 'add pref-flash'])
  })

  it('gives back what ends the lighting: the timer is cleared and the group is left as it was', () => {
    const { timers, count } = clock()
    const { element, classes } = group(100)
    const end = landOnGroup(scroller().content, element, timers)
    end()
    expect(count()).toBe(0)
    expect(classes.has('pref-flash')).toBe(false)
  })

  it('starts the category from its top when no group is named or the one named is not there, and lights nothing', () => {
    const { content } = scroller({ at: 500 })
    const { timers, count } = clock()
    const end = landOnGroup(content, null, timers)
    expect(content.scrollTop).toBe(0)
    expect(count()).toBe(0)
    expect(() => end()).not.toThrow()
  })
})
