import { describe, expect, it, vi } from 'vitest'
import { StoreViews } from './store-view'

const rect = { x: 10, y: 20, width: 100, height: 100 }
const room = new Map([['t', { x: 300, y: 50, width: 800, height: 600 }]])

function setup() {
  const page = { show: vi.fn(), hide: vi.fn(), destroy: vi.fn() }
  const state = { allowed: true }
  const create = vi.fn(() => page as never)
  const relayout = vi.fn()
  return { page, state, create, relayout, views: new StoreViews({ create, allowed: () => state.allowed, relayout }) }
}

describe('the views of the store in a window', () => {
  it('makes one view per tab, lays it over that page and hides it when the tab is off screen', () => {
    const { page, create, relayout, views } = setup()
    expect(views.place('t', rect)).toBe(true)
    expect(views.place('t', { ...rect })).toBe(true)
    expect([create.mock.calls.length, relayout.mock.calls.length]).toEqual([1, 1])
    views.layout(room)
    expect(page.show).toHaveBeenCalledWith({ x: 310, y: 70, width: 100, height: 100 }, 0)
    views.layout(new Map())
    expect(page.hide).toHaveBeenCalledOnce()
  })

  it('ends the view when the page asks for none, when the tab may not have it, and with the window', () => {
    for (const end of ['asked', 'layout', 'dispose'] as const) {
      const { page, state, views } = setup()
      views.place('t', rect)
      if (end === 'asked') views.place('t', null)
      else if (end === 'layout') {
        state.allowed = false
        views.layout(room)
      } else views.dispose()
      expect(page.destroy, end).toHaveBeenCalledOnce()
      expect(page.show).not.toHaveBeenCalled()
    }
  })

  it('answers that nothing is drawn, and writes why, when the page cannot be made', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const views = new StoreViews({ create: () => { throw new Error('no engine') }, allowed: () => true, relayout: vi.fn() })
    expect(views.place('t', rect)).toBe(false)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('offered in a tab'), expect.any(Error))
    warn.mockRestore()
  })

  it('makes nothing for a tab that may not have it', () => {
    const { state, create, views } = setup()
    state.allowed = false
    expect(views.place('t', rect)).toBe(false)
    expect(create).not.toHaveBeenCalled()
  })
})
