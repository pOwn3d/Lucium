// The window is told where the card on screen stands among those waiting (board B15): « 1 sur 2 · Message suivant » is drawn from this.

import { describe, expect, it, vi } from 'vitest'
import { EMPTY_CARD_RING, addCard } from '@shared/notice-cards'
import { createInitialState } from '@shared/sidebar'
import { fakeBrowser, methodsOf } from './browser-fake.test-support'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
vi.mock('../blocking', () => ({ blockingService: () => ({ status: () => 'off', subscribe: () => () => {} }) }))
const { Browser } = await import('./browser')
const shell = methodsOf(Browser.prototype)

const card = (id: number) => ({ id, message: `carte ${id}`, detail: 'détail', action: 'Voir', durationMs: 5000 })

function toastOfSnapshot(ids: number[]): unknown {
  const state = createInitialState({ now: 0, newId: () => 'x' })
  const cardRing = ids.reduce((ring, id) => addCard(ring, card(id) as never), EMPTY_CARD_RING as never)
  const fake = fakeBrowser({ store: { get: () => state }, mediaPlayers: [], peek: null, sidePanel: null, webPanel: null, toast: card(1), cardRing, floatVisible: false, overlayRequest: null, find: null })
  fake.self['saverOfSnapshot'] = () => ({})
  return (shell['snapshot']!.call(fake.self) as { toast: unknown }).toast
}

describe('the card notice in the snapshot', () => {
  it('says its place while another waits behind it, and nothing alone', () => {
    expect(toastOfSnapshot([1, 2])).toMatchObject({ waiting: { current: 1, total: 2 } })
    expect(toastOfSnapshot([1])).not.toHaveProperty('waiting')
  })
})
