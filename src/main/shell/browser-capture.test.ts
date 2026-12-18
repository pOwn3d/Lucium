// The full-page capture of a window: the real method of the class Browser, run on a stand-in (browser-fake.test-support.ts).

import { describe, expect, it, vi } from 'vitest'
import type { CaptureJob } from '../engine/port-page'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => {
  const inert = (prop: string | symbol): boolean => typeof prop === 'symbol' || prop === 'then' || prop === '__esModule'
  const stub: unknown = new Proxy(function () {}, { get: (_t, prop) => (inert(prop) ? undefined : stub), apply: () => stub })
  return new Proxy({} as Record<string, unknown>, { get: (_t, prop) => (inert(prop) ? undefined : stub) })
})

const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

type Key = { type: string; key: string }

/** A window whose page holds each full-page capture until it is aborted or ended by the test. */
function windowWithPage() {
  const ends: Array<() => void> = []
  const onPage = new Set<(key: Key) => void>()
  const page = {
    capture: vi.fn(
      (_full: boolean, _region: undefined, _onCut: unknown, job?: CaptureJob) =>
        new Promise<Buffer>((done, fail) => {
          ends.push(() => done(Buffer.from('png')))
          job?.signal.addEventListener('abort', () => fail(job.signal.reason))
        })
    ),
    watchInput: (listener: (key: Key) => void) => (onPage.add(listener), () => void onPage.delete(listener))
  }
  const fake = fakeBrowser({ fullCapture: false, activePage: () => page })
  return {
    page,
    onPage,
    capture: () => shell['capture']!.call(fake.self, true) as Promise<Buffer | null>,
    end: () => ends.forEach((end) => end()),
    press: (key: string) => onPage.forEach((listener) => listener({ type: 'keyDown', key }))
  }
}

describe('the full-page capture of a window', () => {
  it('takes one at a time, and another once it ended', async () => {
    const w = windowWithPage()
    const first = w.capture()
    const second = w.capture()
    expect(w.page.capture).toHaveBeenCalledTimes(1)
    w.end()
    expect(String(await first)).toBe('png')
    expect(await second).toBeNull()
    const third = w.capture()
    expect(w.page.capture).toHaveBeenCalledTimes(2)
    w.end()
    await third
  })

  it('is cancelled by Escape typed in the page, and stops listening to it', async () => {
    const w = windowWithPage()
    const made = w.capture()
    expect(w.onPage.size).toBe(1)
    w.press('Escape')
    // Ends the capture too: without the listener the test fails on the picture, not on its time limit.
    w.end()
    expect(await made).toBeNull()
    expect(w.onPage.size).toBe(0)
  })
})
