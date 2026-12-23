import { describe, expect, it } from 'vitest'
import { cleanStoreViewRect, storeViewBounds, storeViewShows } from './store-view'

describe('the store drawn in the Extensions page', () => {
  it('takes a rectangle or null from the page, and nothing else', () => {
    const rect = { x: 0, y: 90, width: 800, height: 500 }
    expect(cleanStoreViewRect(rect)).toEqual(rect)
    expect(cleanStoreViewRect(null)).toBeNull()
    for (const bad of [undefined, 'x', {}, { ...rect, url: 'https://a.test' }, { ...rect, x: -1 }, { ...rect, width: Infinity }, { ...rect, height: '5' }, { ...rect, y: 30_000 }]) expect(cleanStoreViewRect(bad)).toBeUndefined()
  })

  it('shows the store and its consent screen, and no other address', () => {
    expect(storeViewShows('https://chromewebstore.google.com/detail/x')).toBe(true)
    expect(storeViewShows('https://consent.google.com/c/o?continue=x')).toBe(true)
    for (const url of ['https://chromewebstore.google.com.evil.example/', 'http://chromewebstore.google.com/', 'https://accounts.google.com/', 'https://google.com/', 'about:blank', 'not an address']) expect(storeViewShows(url)).toBe(false)
  })

  it('never covers more than the page it is drawn in', () => {
    const page = { x: 280, y: 50, width: 1000, height: 700 }
    expect(storeViewBounds(page, { x: 40, y: 100, width: 600, height: 400 })).toEqual({ x: 320, y: 150, width: 600, height: 400 })
    expect(storeViewBounds(page, { x: 40, y: 100, width: 5000, height: 5000 })).toEqual({ x: 320, y: 150, width: 960, height: 600 })
    expect(storeViewBounds(page, { x: 2000, y: 0, width: 10, height: 10 })).toBeNull()
  })
})
