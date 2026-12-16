// The card notices of the shell (board B15): one at a time, the others wait, « Message suivant » and « Plus tard » lose none. The real methods run on a stand-in window.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_CARD_RING, cardPosition, type CardRing } from '@shared/notice-cards'
import { ToastClock } from '@shared/toast'
import type { ShownToast } from './browser-base'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { BrowserCommands } = await import('./browser-commands')
const shell = (BrowserCommands as unknown as { prototype: Record<string, (...args: unknown[]) => unknown> }).prototype

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function notices() {
  const self: Record<string, unknown> = {
    toast: null,
    toastTimer: null,
    toastCounter: 0,
    cardRing: EMPTY_CARD_RING,
    laterCards: [],
    toastClock: new ToastClock(),
    noticeLog: { record: () => undefined, revise: () => undefined },
    guestWords: (words: string) => words,
    publish: () => undefined,
    layout: () => undefined,
    ...Object.fromEntries(['showToast', 'presentToast', 'nextToast', 'laterToast', 'dismissToast', 'dismissToastById', 'runToastAction'].map((name) => [name, shell[name]]))
  }
  const call = (name: string, ...args: unknown[]): unknown => (self[name] as (...given: unknown[]) => unknown).apply(self, args)
  const ran: string[] = []
  const card = (name: string): void => void call('showToast', name, { label: 'Voir', run: () => void ran.push(name) }, undefined, { detail: `${name} : détail` })
  const shown = (): ShownToast | null => self['toast'] as ShownToast | null
  const position = () => cardPosition(self['cardRing'] as CardRing<ShownToast>)
  self['devToolsNotice'] = shell['devToolsNotice']
  return { call, card, shown, position, ran }
}

describe('two notices to read, one after the other', () => {
  it('keeps the first on screen and counts the second', () => {
    const n = notices()
    n.card('un')
    n.card('deux')
    expect(n.shown()?.message).toBe('un')
    expect(n.position()).toEqual({ current: 1, total: 2 })
  })

  it('brings the second once the first is answered, and runs only the action pressed', () => {
    const n = notices()
    n.card('un')
    n.card('deux')
    n.call('runToastAction', n.shown()!.id)
    expect(n.ran).toEqual(['un'])
    expect(n.shown()?.message).toBe('deux')
  })

  it('brings the second when the time of the first runs out, then nothing', () => {
    const n = notices()
    n.card('un')
    n.card('deux')
    vi.advanceTimersByTime(10_000)
    expect(n.shown()?.message).toBe('deux')
    vi.advanceTimersByTime(10_000)
    expect(n.shown()).toBeNull()
  })

  it('walks them with « Message suivant » and loses neither', () => {
    const n = notices()
    n.card('un')
    n.card('deux')
    n.call('nextToast', n.shown()!.id)
    expect(n.shown()?.message).toBe('deux')
    n.call('nextToast', n.shown()!.id)
    expect(n.shown()?.message).toBe('un')
  })

  it('keeps for the next time a notice put off with « Plus tard », behind the new one', () => {
    const n = notices()
    n.card('un')
    n.call('laterToast', n.shown()!.id)
    expect(n.shown()).toBeNull()
    n.card('deux')
    expect(n.shown()?.message).toBe('deux')
    expect(n.position()).toEqual({ current: 1, total: 2 })
  })

  it('lets a short confirmation pass in front and comes back after it', () => {
    const n = notices()
    n.card('un')
    n.call('showToast', 'Lien copié', undefined, undefined, { done: true })
    expect(n.shown()?.message).toBe('Lien copié')
    vi.advanceTimersByTime(3000)
    expect(n.shown()?.message).toBe('un')
  })

  it('forgets a waiting card that is closed by its number', () => {
    const n = notices()
    n.card('un')
    n.card('deux')
    n.call('dismissToastById', n.shown()!.id + 1)
    expect(n.position()).toBeUndefined()
  })

  it('takes a stale « Message suivant » or « Plus tard » for nothing', () => {
    const n = notices()
    n.card('un')
    n.card('deux')
    n.call('nextToast', 99)
    n.call('laterToast', 99)
    expect(n.shown()?.message).toBe('un')
    expect(n.position()).toEqual({ current: 1, total: 2 })
  })

  it('marks a notice that warns', () => {
    const n = notices()
    n.call('showToast', 'Fenêtre bloquée', undefined, undefined, { attention: true })
    expect(n.shown()?.attention).toBe(true)
  })
})

describe('the card on screen while another arrives', () => {
  it('keeps the time it had left: it is not put on screen again', () => {
    const n = notices()
    n.card('un')
    vi.advanceTimersByTime(8000)
    n.card('deux')
    vi.advanceTimersByTime(2000)
    expect(n.shown()?.message).toBe('deux')
  })
})

describe('a failure of the developer tools', () => {
  it('is a notice that warns', () => {
    const n = notices()
    n.call('devToolsNotice', 'Outils indisponibles')
    expect(n.shown()?.attention).toBe(true)
  })
})
