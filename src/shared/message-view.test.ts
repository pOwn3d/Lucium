import { describe, expect, it } from 'vitest'
import { MESSAGE_VIEW, MESSAGES_FIRST_SIZE, messagesBounds, parseMessagesSize } from './message-view'

const page = { x: 330, y: 8, width: 900, height: 700 }

describe('the size the stack of messages reports', () => {
  it('takes whole sizes of a stack of three lines at most, and nothing else', () => {
    expect(parseMessagesSize({ width: 300, height: 80 })).toEqual({ width: 300, height: 80 })
    for (const bad of [null, 'x', [], {}, { width: 300 }, { width: 3.5, height: 80 }, { width: -1, height: 80 }, { width: '300', height: 80 }, { width: 1e9, height: 80 }, { width: 300, height: 5000 }, { width: NaN, height: 80 }]) {
      expect(parseMessagesSize(bad), JSON.stringify(bad)).toBeNull()
    }
  })
})

describe('where the view of the messages goes', () => {
  it('is centred on the page area with its bottom edge on that of the page, so that the stack is 16 px up from it', () => {
    const size = { width: 260 + MESSAGE_VIEW.shadow * 2, height: 40 + MESSAGE_VIEW.margin + MESSAGE_VIEW.shadow }
    expect(messagesBounds(page, size)).toEqual({ x: page.x + (page.width - size.width) / 2, y: page.y + page.height - size.height, width: size.width, height: size.height })
  })

  it('is never over the sidebar to the left of the page area, nor below the page', () => {
    for (const k of [1, 1.25, 1.5]) {
      const bounds = messagesBounds(page, MESSAGES_FIRST_SIZE, k)!
      expect(bounds.x).toBeGreaterThanOrEqual(page.x)
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(page.y + page.height)
    }
  })

  it('is never wider or higher than the page, and follows the zoom of the interface', () => {
    const narrow = { x: 0, y: 0, width: 200, height: 100 }
    const bounds = messagesBounds(narrow, MESSAGES_FIRST_SIZE)!
    expect(bounds.width).toBe(200)
    expect(bounds.height).toBe(100)
    const zoomed = messagesBounds(page, { width: 100, height: 100 }, 1.5)!
    expect(zoomed.width).toBe(150)
    expect(zoomed.height).toBe(150)
  })

  it('has no view for an empty stack', () => {
    expect(messagesBounds(page, { width: 0, height: 0 })).toBeNull()
  })
})

describe('where a card goes (board B15)', () => {
  it('is centred on the page both ways, where a line sits at its foot', () => {
    const page = { x: 200, y: 40, width: 1000, height: 600 }
    const size = { width: 400, height: 200 }
    expect(messagesBounds(page, size, 1, 'middle')).toEqual({ x: 500, y: 240, width: 400, height: 200 })
    expect(messagesBounds(page, size, 1)).toEqual({ x: 500, y: 440, width: 400, height: 200 })
  })
})
