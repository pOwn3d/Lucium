// The answer of the sheet « Lucium {version} est disponible » (design handoff § 14) comes from the window, which is not trusted: only one of the three words, only for the
// offer this window made, and only while its sheet is the panel on screen, reaches the caller. The real `openOverlay`, `closeOverlay`, `offerUpdateSheet` and
// `answerUpdateOffer` of the shell run on a stand-in for the window (browser-fake.test-support.ts).

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OverlayRequest } from '@shared/ipc'
import { methodsOf, overlayHost } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { Browser } = await import('./browser')
const { setLockService } = await import('../lock-service')
const shell = methodsOf(Browser.prototype)

const REAL = ['openOverlay', 'closeOverlay', 'offerUpdateSheet', 'answerUpdateOffer'] as const
const SHEET = { version: '1.1.21', current: '1.1.20', points: ['Un'] }

function windowWithOffer() {
  const fake = overlayHost({}, { updateAnswer: null, ...Object.fromEntries(REAL.map((name) => [name, shell[name]])) })
  const call = <T>(name: string, ...args: unknown[]): T => shell[name]!.call(fake.self, ...args) as T
  const answers: string[] = []
  const offered = (): boolean => call<boolean>('offerUpdateSheet', SHEET, (choice: string) => answers.push(choice))
  return { call, answers, offered, shown: () => fake.self['overlayRequest'] as OverlayRequest | null, pending: () => fake.self['updateAnswer'] }
}

afterEach(() => setLockService(null))

describe('the answer of the update sheet', () => {
  it('says it was not shown over the lock screen, so the caller asks with the box of the system, and keeps no answer', () => {
    setLockService({ isAppLocked: () => true } as never)
    const w = windowWithOffer()
    expect(w.offered()).toBe(false)
    expect(w.shown()).toBeNull()
    expect(w.pending()).toBeNull()
  })

  it('takes only one of the three words, keeps the sheet for « Toutes les nouveautés » and closes it for the others', () => {
    const w = windowWithOffer()
    expect(w.offered()).toBe(true)
    expect(w.shown()?.panel).toBe('updateoffer')
    for (const bad of ['INSTALL', 'install ', '', null, 1, {}, ['install'], '__proto__']) w.call('answerUpdateOffer', bad)
    expect(w.answers).toEqual([])
    w.call('answerUpdateOffer', 'notes')
    expect(w.shown()?.panel).toBe('updateoffer')
    w.call('answerUpdateOffer', 'install')
    expect(w.answers).toEqual(['notes', 'install'])
    expect(w.shown()).toBeNull()
    // Answered once: a second word, sent late, reaches no one.
    w.call('answerUpdateOffer', 'install')
    expect(w.answers).toEqual(['notes', 'install'])
  })

  it('answers nothing once the sheet was left without a choice (« Plus tard »), nor while another panel is on screen', () => {
    const w = windowWithOffer()
    w.offered()
    w.call('closeOverlay')
    w.call('answerUpdateOffer', 'install')
    expect(w.answers).toEqual([])
    const other = windowWithOffer()
    other.offered()
    other.call('openOverlay', { panel: 'downloads' })
    other.call('answerUpdateOffer', 'install')
    expect(other.answers).toEqual([])
  })

  it('is not shown over another panel: the caller then asks with the box of the system', () => {
    const w = windowWithOffer()
    w.call('openOverlay', { panel: 'downloads' })
    expect(w.offered()).toBe(false)
    expect(w.shown()?.panel).toBe('downloads')
  })
})
