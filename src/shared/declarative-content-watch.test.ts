// @vitest-environment happy-dom
// The script that judges the `css` of a condition, run in a document: what it finds, and when it answers again.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchSelectorsInPage } from './declarative-content-watch'

const settled = async (promise: Promise<unknown>): Promise<boolean> => {
  let done = false
  void promise.then(() => (done = true))
  await vi.advanceTimersByTimeAsync(1000)
  return done
}

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('the watch of a page', () => {
  it('finds the selectors that show an element, not those of an element that display: none hides', async () => {
    document.body.innerHTML = '<video></video><div style="display: none"><audio></audio></div><img style="display: none">'
    await expect(watchSelectorsInPage(['video', 'audio', 'img', 'form'], null)).resolves.toEqual(['video'])
  })

  it('answers again only when what it finds changes', async () => {
    vi.useFakeTimers()
    const next = watchSelectorsInPage(['video'], [])
    document.body.innerHTML = '<p>text</p>'
    expect(await settled(next)).toBe(false)
    document.body.append(document.createElement('video'))
    expect(await settled(next)).toBe(true)
    await expect(next).resolves.toEqual(['video'])
    const hidden = watchSelectorsInPage(['video'], ['video'])
    document.querySelector('video')!.setAttribute('style', 'display: none')
    await vi.advanceTimersByTimeAsync(1000)
    await expect(hidden).resolves.toEqual([])
  })

  it('gives way to a later watch of the same page', async () => {
    const first = watchSelectorsInPage(['video'], [])
    await expect(watchSelectorsInPage(['video'], null)).resolves.toEqual([])
    await expect(first).resolves.toBeNull()
  })

  it('finds nothing by a selector it cannot read, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    document.body.innerHTML = '<video></video>'
    await expect(watchSelectorsInPage([':::', 'video'], null)).resolves.toEqual(['video'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot be read'), ':::', expect.anything())
    warn.mockRestore()
  })
})
