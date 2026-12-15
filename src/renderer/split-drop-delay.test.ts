// @vitest-environment happy-dom
// The zone of the drop veil shows 150 ms after the pointer comes onto the page (SPEC § 13), not at once: a tab dragged across the page on its way
// somewhere else opens no box. The zone is followed during the wait, so what shows at its end is where the pointer is then; leaving the page starts
// the wait again. « Réduire les animations » cuts the move of the box, never this wait (split-drop-label.test.ts reads those rules).

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage } from '@shared/i18n'
import { DROP_VEIL } from '@shared/split-drop'
import { mount, type Mounted } from './dom.test-support'
import { DRAG_TYPE } from './sidebar-dnd'

const main = vi.hoisted(() => ({ drops: [] as string[] }))
vi.mock('./api', () => ({ api: () => ({ splitDrop: (zone: string) => void main.drops.push(zone), closeOverlay: () => undefined }), useSnapshot: () => null }))
import { SplitDrop } from './SplitDrop'

const SIZE = { width: 800, height: 600 }
let view: Mounted | null = null

beforeEach(() => {
  setLanguage('fr')
  vi.useFakeTimers()
  main.drops.length = 0
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: SIZE.width, bottom: SIZE.height, x: 0, y: 0, width: SIZE.width, height: SIZE.height, toJSON: () => ({}) } as DOMRect)
})
afterEach(() => {
  view?.unmount()
  view = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** A drag event of a tab row of the sidebar at (x, y) of the page, sent to the veil. */
function drag(type: 'dragenter' | 'dragover' | 'dragleave' | 'drop', x: number, y: number): void {
  const veil = view!.container.querySelector('.split-drop')!
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, {
    clientX: { value: x },
    clientY: { value: y },
    relatedTarget: { value: null },
    dataTransfer: { value: { types: [DRAG_TYPE], dropEffect: 'none' } }
  })
  act(() => void veil.dispatchEvent(event))
}

const boxOpen = (): boolean => view!.container.querySelector('.sd-box.open') !== null
const label = (): string | null => view!.container.querySelector('.sd-label')?.textContent ?? null
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))

describe('the zone of the drop veil', () => {
  it('waits 150 ms after the pointer came onto the page', () => {
    expect(DROP_VEIL.appearMs).toBe(150)
  })

  it('shows nothing before 150 ms have passed on the page, then the zone under the pointer', () => {
    view = mount(createElement(SplitDrop, { size: SIZE, snapshot: null }))
    drag('dragenter', 760, 300)
    drag('dragover', 760, 300)
    expect(boxOpen()).toBe(false)
    wait(DROP_VEIL.appearMs - 1)
    expect(boxOpen()).toBe(false)
    wait(1)
    expect(boxOpen()).toBe(true)
    expect(label()).toBe('Scinder à droite')
  })

  it('shows where the pointer is at the end of the wait, not where it came in', () => {
    view = mount(createElement(SplitDrop, { size: SIZE, snapshot: null }))
    drag('dragenter', 760, 300)
    wait(100)
    drag('dragover', 400, 590)
    wait(50)
    expect(label()).toBe('Scinder en bas')
  })

  it('follows the pointer at once once the zone shows', () => {
    view = mount(createElement(SplitDrop, { size: SIZE, snapshot: null }))
    drag('dragover', 760, 300)
    wait(DROP_VEIL.appearMs)
    drag('dragover', 400, 590)
    expect(label()).toBe('Scinder en bas')
  })

  it('waits again when the pointer leaves the page and comes back', () => {
    view = mount(createElement(SplitDrop, { size: SIZE, snapshot: null }))
    drag('dragover', 760, 300)
    wait(DROP_VEIL.appearMs)
    expect(boxOpen()).toBe(true)
    drag('dragleave', -5, 300)
    expect(boxOpen()).toBe(false)
    drag('dragover', 760, 300)
    wait(DROP_VEIL.appearMs - 1)
    expect(boxOpen()).toBe(false)
    wait(1)
    expect(boxOpen()).toBe(true)
  })

  it('drops where the pointer is, even before the zone shows', () => {
    view = mount(createElement(SplitDrop, { size: SIZE, snapshot: null }))
    drag('dragover', 760, 300)
    drag('drop', 760, 300)
    expect(main.drops).toEqual(['right'])
  })

  it('stops waiting when the veil goes away', () => {
    view = mount(createElement(SplitDrop, { size: SIZE, snapshot: null }))
    drag('dragover', 760, 300)
    view.unmount()
    view = null
    expect(vi.getTimerCount()).toBe(0)
  })
})
